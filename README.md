# ☕ Sip & Connect

Random coffee-chat pairing for Slack — opt in, get matched with someone in your Circle, say hi, and pick your own time.

## Two branches, three ways to run it

| Branch | What it is |
|---|---|
| `main` | The full product: real Slack integration **and** the local mock-Slack test harness. One branch does both jobs. The only switch between "talk to real Slack" and "talk to the mock" is the `SLACK_API_URL` environment variable (set = mock, unset = real Slack). The app runs the same code either way. |
| `web-only` | A branch off `main` for a no-Slack pilot with a person in the middle: people join from a web link, the organizer runs a round and copies each hello by hand. No Slack secrets needed. Slash commands, buttons, reminders and feedback DMs are parked. |

| Run mode | Branch | Slack secrets | `SLACK_API_URL` | How |
|---|---|---|---|---|
| **Production, real Slack** | `main` | real `SLACK_BOT_TOKEN` + `SLACK_SIGNING_SECRET` | unset | Deploy to Webflow Cloud, create the Slack app from `slack/manifest.json`, point its URLs at `/api/slack/*`. See "Switching to a real Slack workspace". |
| **Local dev, against the mock** | `main` | throwaway local values in `.dev.vars` | `http://localhost:4010` | `npm run dev -- -p 3100`, then `npm run slack:mock` (or `npm run slack:tour` for a guided run), then `npm run test:local`. |
| **Web-only manual pilot** | `web-only` | none | n/a | See below. |

### The web-only pilot

For trying the idea with real people before any Slack app exists. Nothing here calls Slack: with no `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` set, every Slack code path is switched off.

1. An organizer opens `/start`, names a Circle and says who they are. They land on the Circle page with a **join link** to share.
2. People open `/join/<circleId>`, give a name, a short intro and (optionally) a Slack handle, and land on `/me`. `/me` is the same page as on `main`: edit your intro, pause, skip the next round, add a photo.
3. The organizer runs a round from the Circle page. Pairs are written to the database and **nothing is sent**. They get a **Round announcements** page: one ready-to-send hello per person (both intros, two starters), a copy button for each, and **Copy all**. They send those over Slack or however they like.

```bash
git checkout web-only
npm install
cp .dev.vars.example .dev.vars   # delete every SLACK_* line; keep MAGIC_LINK_SECRET and APP_BASE_URL
npm run db:migrate:local
npm run dev -- -p 3200           # APP_BASE_URL should be http://localhost:3200
npm run test:web-only            # checks the whole pilot flow against that server
```

What to know before you rely on it:
- **Identity is a cookie.** Nobody signs in; each person gets a signed session cookie that lasts two weeks. Lose the browser or clear cookies and that person is locked out of their page, and joining again makes a second entry. That is fine for a short pilot.
- **Same schema as `main`.** A web person's `slack_user_id` is `web:<uuid>`, with `@handle` appended when they gave one. A web Circle's `slack_channel_id` is `web:<circleId>`. Nothing in the database changed.
- **No cadence, no reminders, no feedback DMs.** The organizer runs every round by hand.
- **Parked, not deleted.** The Slack routes (`/api/slack/*`, `/api/rounds/remind`, `/api/rounds/feedback`) answer `404 slack_not_enabled`, so the build stays whole.
- **Needs only** `MAGIC_LINK_SECRET` and `APP_BASE_URL`. The `/start` and `/join` routes switch themselves off if Slack secrets are present.

## What it does

People opt into a **Circle** (one Slack channel = one Circle). On a cadence, the app pairs members at random, DMs the first hello with each person's short intro and a couple of conversation starters, then steps back so the pair picks their own time. It's not only 1:1 — Circles also build community through a shared wall (opt-in selfies, highlights, member-submitted questions) and a self-improving starter library. People pause or skip a round *before* pairing, never after.

## Stack

| Layer | Choice |
|-------|--------|
| App | Next.js 15+ on **Webflow Cloud** (Cloudflare Workers / edge, OpenNext adapter) |
| Data | **D1** (SQLite) for relational data, **KV** for magic-link nonces/sessions, **R2** for wall photos |
| Identity + messaging | **Slack** (Web API) — no custom sign-in |
| Auth to web UI | Magic links (signed tokens via `jose`) |
| Scheduler | Scheduled **Slack Workflow** → webhook (Webflow Cloud has no native cron) |

## Architecture

One Next.js app does three jobs: **web pages** (magic-link UI: **`/me`** is the one page for a person, with their profile photo, every Circle they are in with its own pause and skip, wall links, pairing history and a feedback modal; **`/circle/<id>`** is the organizer's Circle setup; **`/dashboard`** lists the Circles they run), **API routes** (`/api/slack/*`, `/api/rounds/*`, `/api/magic/verify`, and session-gated UI actions), and **D1/KV/R2** read/write at runtime. Slack is the entry point and messaging layer; a scheduled Slack Workflow triggers rounds and reminders. See `docs/build-spec.md` for the full design.

## Data model (D1)

`circles` · `participants` · `rounds` · `pairs` · `conversation_starters` (+ `pair_starters`, `starter_votes`) · `circle_wall` · `feedback`. No PII beyond Slack ID, display name, and the self-written intro. Photos are opt-in and deletable. Full schema in `docs/build-spec.md` §3.

## Local development

```bash
npm install
npm run dev        # Wrangler emulates the Workers runtime + D1/KV/R2 bindings locally
```

Apply the D1 schema with `wrangler d1 migrations apply <DB>`. Local env vars go in a `.dev.vars` file (same format as `.env`) — **never commit it**. Real secrets live in the Webflow Cloud dashboard, not in the repo.

### Test locally before pushing

1. `cp .dev.vars.example .dev.vars` and put **throwaway local values** in it (never real tokens or production secrets). `APP_BASE_URL` must match the port you run on.
2. `npm run db:migrate:local`, then `npm run dev` (add `-- -p 3100` to match a 3100 `APP_BASE_URL`).
3. **Slack flows, no Slack:** in a second terminal run `npm run test:local`. It starts a fake Slack API, sends correctly signed `/sip` requests, and checks signatures, setup, join, magic links, `/me` and `/api/me`. It refuses to run unless `SLACK_API_URL` points at localhost, and it cleans up its own rows.
4. **Open `/me` in a browser:** `npm run mint-link -- U12345` prints a working login link for that Slack user ID. The user needs a participant row first (join in Slack, or insert one with `npx wrangler d1 execute DB --local --command "..."`).
5. **Closest to production:** `npm run preview` builds with OpenNext and runs on the Workers runtime.

### Try it with a mock Slack (no Slack account or install)

```bash
npm run dev -- -p 3100     # terminal 1 (needs SLACK_API_URL=http://localhost:4010 in .dev.vars)
npm run slack:mock         # terminal 2, then open http://localhost:4010
```

The mock plays the workspace. Pick a person and a channel, type `/sip join` or `/sip me` (organizers also `/sip setup`), and read the replies and DMs. Magic links in the DMs open your local app. **Reset local data** empties your local Circles and people (seed starters stay). It can't run at the same time as `npm run test:local`, since both use port 4010. To use real Slack instead, remove `SLACK_API_URL` and see `npm run slack:dev`.

**What the mock does like Slack**
- **Inbound:** It signs every request with your real `SLACK_SIGNING_SECRET`. Slash commands carry Slack's full field set. Button clicks are full `block_actions` payloads, and the `action_id`, `block_id` and `value` come from the buttons the app really posted, never typed by hand. Events use the `url_verification` and `event_callback` envelopes.
- **Outbound:** It checks the Bearer token (`invalid_auth`, `not_authed`) and the content type (`invalid_post_type`), and answers `conversations.open`, `chat.postMessage` and `users.info` in Slack's shape, with `ts` and `block_id`s. The banner has "Simulate Slack trouble" (`channel_not_found`, `not_in_channel`, `user_not_found`, `ratelimited` with `Retry-After`) and a "Slow Slack" switch, so you can see how the app copes.
- **Inbox:** `http://localhost:4010/inbox` lists, per person, the exact request and response of every call the app made, with the full DM text and blocks. `.slack-mock/calls.jsonl` holds the same as JSON. It contains DM text and magic-link tokens, so it stays local and git ignores it.
- **No special cases in the app:** The app runs the same code locally and live. The mock only stands in for Slack's endpoints. The one config-gated detail is that the app accepts a `response_url` on the `SLACK_API_URL` origin under `/hooks/`, and only when `SLACK_API_URL` is set.

### Guided tour

```bash
npm run dev -- -p 3100        # terminal 1
npm run slack:tour            # terminal 2
```

The tour clears your **local** Circles and people, then walks a whole lifecycle and prints each step: `/sip setup`, four people join and save intros through their magic links, a round, each match DM, reminders, Skip and Pause clicks through the real interactivity route, feedback DMs, connect, rating and starter-vote clicks, then `/me`, the Circle setup page and `/dashboard`. When it ends, the mock stays up so you can click through the same session at `http://localhost:4010` (add `-- --no-hold` to exit instead).

## Switching to a real Slack workspace

**No app code changes.** The only changes are configuration:

1. Unset `SLACK_API_URL`, so the app talks to `slack.com`.
2. Set the real `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `MAGIC_LINK_SECRET`, `RUN_SECRET` and `APP_BASE_URL` (in `.dev.vars` locally, in the Webflow Cloud dashboard when deployed).
3. Create the Slack app from `slack/manifest.json`. For a deployed app, set the manifest's `socket_mode_enabled` to `false` and fill in the request URLs.
4. Point the slash command, interactivity and events request URLs at `<APP_BASE_URL>/api/slack/commands`, `/api/slack/interactivity` and `/api/slack/events`.
5. Add the scheduled Slack Workflows that call `/api/rounds/remind`, `/api/rounds/run` and `/api/rounds/feedback` with the `x-run-secret` header (see Scheduling).

## Verify on first live test

The mock can't promise these. Check them the first time you use a real workspace:

- **Bot scopes:** the five scopes in the manifest are enough for every call the app makes.
- **First DMs:** whether the bot can DM a person who has never opened a DM with it (`im:write` and reachability).
- **3-second ack:** that real Slack gets its acknowledgement in time on a cold start. The mock only proves the app acks before it does slow work.
- **Rate limits:** the app retries once after `Retry-After`. Real limits are tighter than the mock's.
- **Block Kit:** how the messages look. The mock draws blocks in a simplified way, and real Slack decides how `replace_original` shows.
- **Scheduled Workflows:** that the web-request step can send the `x-run-secret` header.

## Scheduling (Slack Workflows)

Webflow Cloud has no cron, so scheduled Slack Workflows call the app. Make three workflows per cadence in Workflow Builder, each with a schedule trigger and a "Send a web request" step:

| Workflow | When | POST to | Body |
|----------|------|---------|------|
| Reminder | `reminder_lead_days` (default 2) before pairing | `APP_BASE_URL/api/rounds/remind` | `{"cadence":"weekly"}` |
| Pairing | the pairing time | `APP_BASE_URL/api/rounds/run` | `{"cadence":"weekly"}` |
| Feedback | a day or two after pairing | `APP_BASE_URL/api/rounds/feedback` | `{"cadence":"weekly"}` |

The feedback workflow DMs each person in the Circle's latest round "did you connect?", a 1-5 rating and a vote on each starter. Each pair is asked once, so a double-fired workflow is harmless. Send the header `x-run-secret` with the value of `RUN_SECRET` on every one. Use `biweekly` for the other cadence. Manual Circles never run from a schedule; organizers use `/sip run`. A reminder body can add `"day":"Friday"` to name the pairing day; otherwise the app adds the Circle's lead days to today. A cadence run skips any Circle that already paired in the last 6 hours, so a double-fired workflow can't pair twice. Check that your workspace's web request step can send a custom header; I haven't verified that.

You can try both calls locally: in the mock Slack, the **Scheduler** buttons stand in for the workflows.

## Commands and pages

Only three commands exist; everything else is on a page.

| Command | What it does |
|---|---|
| `/sip join` | Adds you to the channel's Circle and DMs a link to `/me`. |
| `/sip me` | DMs a fresh link to `/me`. |
| `/sip setup` | Organizers only. In a channel with no Circle it creates one. In an existing Circle it DMs the creator a link to that Circle's setup page, which also links to every Circle they run. |

`/me` holds your photo, your Circles (pause, skip, intro, wall), your pairing history and feedback. `/circle/<id>` holds cadence, pause, run a round, who's in and feedback. There is no `/history` or `/feedback` page.

## Environment variables & secrets

Set these as **Secrets** in the Webflow Cloud environment (names only — no values in the repo):

| Name | Purpose |
|------|---------|
| `SLACK_BOT_TOKEN` | Send DMs / reminders via the Slack Web API |
| `SLACK_SIGNING_SECRET` | Verify inbound Slack request signatures |
| `MAGIC_LINK_SECRET` | Sign & verify magic-link tokens and sessions |
| `RUN_SECRET` | Shared header so only the scheduled workflow can hit `/api/rounds/*` |
| `APP_BASE_URL` | Public base URL of the deployed app (used to build magic links) |

Bindings (`wrangler.jsonc`): `DB` (D1), `KV` (KV namespace), `BUCKET` (R2).

## Deploy (Webflow Cloud)

Pushes to the connected GitHub repo build and deploy automatically. Don't set `basePath`/`assetPrefix` — Webflow Cloud sets the mount path (e.g. `/app`) at build time. Route handlers run on the Workers runtime via the OpenNext adapter; don't add `export const runtime = 'edge'`.

## Slack app setup

Create a Slack app with scopes `commands`, `chat:write`, `im:write`, `mpim:write`, `users:read`. Point the slash command, interactivity, and events request URLs at the deployed `/api/slack/*` paths (verify the raw-body signature; ack within 3s). Add scheduled Workflows with a "send a web request" step to `/api/rounds/remind` and `/api/rounds/run`, passing the `RUN_SECRET` header.

## Security

Magic links carry a **signed token** (`{ sub, dest, jti, exp }` via `jose`) — not a raw ID, and the destination path is inside the signature. Links are single-use (nonce in KV) and short-lived. Authorization is decided server-side from the verified identity on every write, never from client input: you can only edit your own records, and only a Circle's organizer can change that Circle. Inbound Slack requests are signature-verified over the raw body.

## Companion docs

- `docs/build-spec.md` — full spec (schema, routes, flows, build order, acceptance criteria)
- `DESIGN.md` — brand system (palette, type, motifs)
