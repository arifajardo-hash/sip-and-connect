# ☕ Sip & Connect

Random coffee-chat pairing for Slack — opt in, get matched with someone in your Circle, say hi, and pick your own time.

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

One Next.js app does three jobs: **web pages** (magic-link UI for intro, pause/skip, history, feedback, photo, wall, plus an organizer **dashboard**), **API routes** (`/api/slack/*`, `/api/rounds/*`, `/api/magic/verify`, and session-gated UI actions), and **D1/KV/R2** read/write at runtime. Slack is the entry point and messaging layer; a scheduled Slack Workflow triggers rounds and reminders. See `docs/build-spec.md` for the full design.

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

The mock plays the workspace. Pick a person and a channel, type `/sip setup`, `/sip join`, `/sip me`, and read the replies and DMs. Magic links in the DMs open your local app. **Reset local data** empties your local Circles and people (seed starters stay). It can't run at the same time as `npm run test:local`, since both use port 4010. To use real Slack instead, remove `SLACK_API_URL` and see `npm run slack:dev`.

## Scheduling (Slack Workflows)

Webflow Cloud has no cron, so scheduled Slack Workflows call the app. Make three workflows per cadence in Workflow Builder, each with a schedule trigger and a "Send a web request" step:

| Workflow | When | POST to | Body |
|----------|------|---------|------|
| Reminder | `reminder_lead_days` (default 2) before pairing | `APP_BASE_URL/api/rounds/remind` | `{"cadence":"weekly"}` |
| Pairing | the pairing time | `APP_BASE_URL/api/rounds/run` | `{"cadence":"weekly"}` |
| Feedback | a day or two after pairing | `APP_BASE_URL/api/rounds/feedback` | `{"cadence":"weekly"}` |

The feedback workflow DMs each person in the Circle's latest round "did you connect?", a 1-5 rating and a vote on each starter. Each pair is asked once, so a double-fired workflow is harmless. Send the header `x-run-secret` with the value of `RUN_SECRET` on every one. Use `biweekly` for the other cadence. Manual Circles never run from a schedule; organizers use `/sip run`. A reminder body can add `"day":"Friday"` to name the pairing day; otherwise the app adds the Circle's lead days to today. A cadence run skips any Circle that already paired in the last 6 hours, so a double-fired workflow can't pair twice. Check that your workspace's web request step can send a custom header; I haven't verified that.

You can try both calls locally: in the mock Slack, the **Scheduler** buttons stand in for the workflows.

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
