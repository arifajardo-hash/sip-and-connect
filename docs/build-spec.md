# Sip & Connect — Build Spec (for Claude Code)

A random coffee-chat pairing tool for Slack. People opt into a **Circle**, get matched at random on a cadence, meet over a short virtual coffee, and the tool handles the intro and conversation starters over Slack DM. Built as a **Next.js app on Webflow Cloud**. No Webflow Source — this is a standard codebase Claude Code builds and pushes to GitHub; Webflow Cloud auto-deploys on push.

> Companion file: **`DESIGN.md`** holds the brand system (palette, type, motifs). Implement the UI from it.

---

## 1. Stack & platform

- **Framework:** Next.js 15+ (App Router, TypeScript, React 19).
- **Host:** Webflow Cloud — runs on Cloudflare Workers (`workerd`) via the OpenNext Cloudflare adapter. Deployed to its own domain; auto-deploys on push to `main`.
- **Repo:** `arifajardo-hash/sip-and-connect` (already created and connected to the Webflow Cloud app).
- **Data:**
  - **D1 (SQLite)** — relational data (circles, participants, rounds, pairs, starters, wall, feedback). Accessed via the Workers binding.
  - **KV** — single-use magic-link nonces, lightweight rate-limit counters.
  - **R2** — opt-in wall photos.
- **Messaging/identity:** Slack Web API (bot). No custom sign-in — Slack is identity; the web UI is reached by magic link.
- **Auth library:** `jose` (signed tokens, HS256), WebCrypto for Slack signature verification (native on Workers).
- **Scheduler:** Webflow Cloud has **no native cron** → a scheduled **Slack Workflow** hits the app's run/remind endpoints on cadence.

**Config notes:** Don't set `basePath`/`assetPrefix` (Webflow Cloud sets the mount path at build). Declare D1/KV/R2 bindings in `wrangler.jsonc` and `cloudflare-env.d.ts`. Env vars/secrets are set in the Webflow Cloud dashboard, injected at runtime (not available at build). Route handlers run on Workers via the OpenNext adapter's node-compat — do **not** add `export const runtime = 'edge'` (that selects Next's native Edge runtime and will mislead/break). D1 migrations apply with `wrangler d1 migrations apply <DB>` (or `d1 execute`) against the bound database — Webflow Cloud won't auto-run `.sql` files; confirm how migrations run on deploy.

---

## 2. Core concepts

- **Circle** = one Slack channel. A leader adds the bot and runs setup; whoever opts in from that channel is that Circle's pool. Pairing happens within a Circle. (Cross-Circle matching by interests is explicitly out of scope — leave a hook, don't build it.)
- **Roles:**
  - *Participant* — opts in, writes an intro, pauses/skips, shares to the wall, gives feedback.
  - *Circle organizer* — configures their own Circle (cadence, etc.), sees its dashboard. In-app.
  - *Platform/owner* — no in-app controls for app behavior or anything security-sensitive; those are code/DB changes only.
- **Opt-out is before pairing, never after.** No "skip this person" button on a delivered match. People skip the next round or pause via a pre-round reminder or the web UI.
- **Any organizer change that affects participants** (e.g., cadence) posts a Slack notice to that Circle.
- **Community, not only 1:1.** Starters can be community-submitted; a Circle wall holds opt-in photos/highlights/questions.

---

## 3. Data model — D1 schema

Timestamps are ISO strings. `*_id` are text UUIDs. Small arrays are JSON text columns; votes and pair↔starter use join tables. "Recent partners" are derived by querying recent `pairs`, not stored.

```sql
CREATE TABLE circles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slack_channel_id TEXT NOT NULL UNIQUE,
  organizer_slack_ids TEXT NOT NULL,          -- JSON array of Slack user IDs
  cadence TEXT NOT NULL DEFAULT 'manual',      -- 'manual' | 'weekly' | 'biweekly'
  reminder_lead_days INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'active',        -- 'active' | 'paused'
  created_at TEXT NOT NULL
);

CREATE TABLE participants (
  id TEXT PRIMARY KEY,
  slack_user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  intro TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',        -- 'active' | 'paused'
  opt_out_next_round INTEGER NOT NULL DEFAULT 0,
  opted_in_at TEXT NOT NULL,
  UNIQUE (circle_id, slack_user_id)
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  status TEXT NOT NULL DEFAULT 'scheduled',     -- 'scheduled' | 'paired' | 'closed'
  created_at TEXT NOT NULL,
  paired_at TEXT
);

CREATE TABLE pairs (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  circle_id TEXT NOT NULL REFERENCES circles(id),
  member_a_id TEXT NOT NULL REFERENCES participants(id),
  member_b_id TEXT NOT NULL REFERENCES participants(id),
  member_c_id TEXT REFERENCES participants(id),  -- nullable; the odd-one-out trio
  status TEXT NOT NULL DEFAULT 'sent',          -- 'sent' | 'connected' | 'not_yet'
  value_rating INTEGER,                          -- 1..5, nullable (session feedback)
  created_at TEXT NOT NULL
);

CREATE TABLE conversation_starters (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  category TEXT,
  source TEXT NOT NULL DEFAULT 'seed',           -- 'seed' | 'community'
  author_slack_id TEXT,                           -- set for community submissions
  circle_id TEXT REFERENCES circles(id),          -- set for community submissions
  score INTEGER NOT NULL DEFAULT 0,               -- aggregate of starter_votes
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE pair_starters (                       -- starters sent with a pair
  pair_id TEXT NOT NULL REFERENCES pairs(id),
  starter_id TEXT NOT NULL REFERENCES conversation_starters(id),
  PRIMARY KEY (pair_id, starter_id)
);

CREATE TABLE starter_votes (                       -- one vote per person per starter
  starter_id TEXT NOT NULL REFERENCES conversation_starters(id),
  slack_user_id TEXT NOT NULL,
  value INTEGER NOT NULL,                           -- +1 / -1
  PRIMARY KEY (starter_id, slack_user_id)
);

CREATE TABLE circle_wall (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  author_slack_id TEXT NOT NULL,
  type TEXT NOT NULL,                              -- 'photo' | 'highlight' | 'question'
  text TEXT,
  image_key TEXT,                                 -- R2 object key for 'photo'
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  from_slack_id TEXT NOT NULL,
  kind TEXT NOT NULL,                             -- 'product_idea' | 'bug'
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',             -- 'new' | 'triaged'
  created_at TEXT NOT NULL
);

CREATE INDEX idx_participants_circle ON participants(circle_id, status);
CREATE INDEX idx_pairs_round ON pairs(round_id);
CREATE INDEX idx_pairs_members ON pairs(member_a_id, member_b_id);
CREATE INDEX idx_rounds_circle ON rounds(circle_id, created_at);
```

**KV:** `nonce:<jti>` → used flag (TTL = token lifetime) for single-use magic links; optional `rl:<key>` counters.
**R2:** wall photos under `wall/<circleId>/<uuid>.<ext>`.

No PII beyond Slack ID, display name, and the self-written intro. Photos are opt-in and deletable.

---

## 4. Environment variables & secrets

Set as Secrets in the Webflow Cloud dashboard (values never in the repo):

| Name | Purpose |
|------|---------|
| `SLACK_BOT_TOKEN` | Slack Web API calls (DMs, reminders) |
| `SLACK_SIGNING_SECRET` | Verify inbound Slack request signatures |
| `MAGIC_LINK_SECRET` | Sign/verify magic-link tokens and session cookies |
| `RUN_SECRET` | Shared header gating `/api/rounds/*` to the scheduler |
| `APP_BASE_URL` | Public base URL of the deployed app (for building magic links) |

Bindings (in `wrangler.jsonc`): `DB` (D1), `KV` (KV namespace), `BUCKET` (R2).

---

## 5. API routes

All under `src/app/api/`. Slack routes verify the Slack signature; run routes require the `RUN_SECRET` header; UI action routes require a valid session cookie and authorize from the verified identity.

**Slack handler rules (critical on the Workers runtime):** Slack posts `application/x-www-form-urlencoded`, not JSON. In every `/api/slack/*` handler, read `await req.text()` **first** and verify the v0 HMAC signature over that **raw** body (with `X-Slack-Request-Timestamp`; reject >5-min skew), *then* parse form params — for interactivity the payload is a single `payload=` field you `JSON.parse`. Never call `req.json()`. Slack also needs a **200 ack within 3 seconds**, so acknowledge immediately and do slow work (DMs, pairing, channel notices) after via `ctx.waitUntil(...)` or a `response_url`/`trigger_id` follow-up. (`/api/rounds/*` is workflow-triggered and exempt.)

| Route | Method | Auth | Purpose |
|-------|--------|------|---------|
| `/api/slack/commands` | POST | Slack sig | Slash command `/sip` (`setup`, `join`, `me`, `history`, `feedback`, `wall`, `dashboard`, `pause`, `resume`, `run`) |
| `/api/slack/interactivity` | POST | Slack sig | Button actions: skip-next, pause, "did you connect?" + value, starter 👍/👎 |
| `/api/slack/events` | POST | Slack sig | (Optional) URL verification + events |
| `/api/magic/verify` | GET | token | Validate magic link, mark nonce used, set session cookie, redirect to the signed destination |
| `/api/rounds/run` | POST | `RUN_SECRET` | Pair the Circles matching a `cadence` (or a single `circleId`) in the body; write round+pairs, DM matches |
| `/api/rounds/remind` | POST | `RUN_SECRET` | Pre-round reminders (skip/pause) for Circles matching a `cadence`/`circleId` |
| `/api/circles/update` | POST | session + organizer | Update own Circle's cadence/status; post a change notice to the channel |
| `/api/me` | POST | session | Update own intro / status |
| `/api/feedback` | POST | session | Create product feedback |
| `/api/wall` | POST | session | Create a wall post (text, or `multipart/form-data` photo → R2) |
| `/api/wall/image/[id]` | GET | — | Stream a wall photo from R2 (objects aren't public) with its content-type |
| `/api/starters/vote` | POST | session | Up/down a starter (upsert into starter_votes, recompute score) |

**Magic links:** the bot DMs `APP_BASE_URL/api/magic/verify?token=…` from a freshly signed token. The **destination path is a claim inside the signed token** (never an unsigned `?next=`), to prevent open redirects. Because links are single-use and short-lived, each `/sip <section>` command (`me`, `history`, `feedback`, `wall`, `dashboard`) DMs a **fresh** link to that page; the `dashboard` link is issued only to a Circle organizer.

---

## 6. Web pages (App Router)

Built from `DESIGN.md`. Each page shows only the viewer's own data plus opt-in Circle content.

- `/` — landing, brand, "what is this."
- `/me` — magic-link gated: edit intro, pause/skip toggles.
- `/history` — your past rounds + who you met.
- `/feedback` — product feedback form.
- `/wall/[circleId]` — the Circle wall/gallery (opt-in posts) + a "share" form.
- `/dashboard` — **organizer dashboard** (replaces the old Source "custom view"): for each Circle the organizer owns — active/paused participants, the latest round's pairings, round history, feedback, and the cadence setting (→ `/api/circles/update`). Read-only reporting apart from cadence/pause; no control that changes how the app itself works. Organizer-gated via session identity.

---

## 7. Flows

**Setup** — organizer runs `/sip setup` in a channel → create a Circle (invoking `channel_id`, organizer id, default cadence).

**Join** — member runs `/sip join` → the Circle is resolved from the invoking `channel_id` (if that channel has no Circle, the bot replies to ask an organizer to run `/sip setup` first) → bot DMs a magic link → `/me` → writes intro → participant row created (display name via `users.info`), status active, in for next round.

**Cadence / settings change** — an organizer changes cadence or pauses their Circle from `/dashboard` (→ `POST /api/circles/update`, organizer-gated). Any change that affects participants posts a short notice to the Circle's Slack channel, so nothing shifts under people silently.

**Round** (`/api/rounds/run`):
1. Select the Circle(s) due — those matching the `cadence`/`circleId` in the request. `manual` Circles never auto-run.
2. Eligible = participants with `status='active'` and `opt_out_next_round=0`.
3. **Matching:** shuffle eligible; pair greedily; avoid each person's partners from the last K rounds (K=2, query `pairs`); odd count → fold the last person into a trio. Write `rounds` + `pairs`.
4. Pick 2 starters per pair: highest `score`, ties random, prefer not-recently-sent; record in `pair_starters`.
5. Deliver: open a DM/MPIM via `conversations.open`, then `chat.postMessage` introducing the pair with both intros + the 2 starters. Set `rounds.status='paired'`, `pairs.status='sent'`.
6. Reset `opt_out_next_round=0` for the Circle after pairing.

**Reminder** (`/api/rounds/remind`, `reminder_lead_days` before): DM each active participant — "Next round pairs {day}. You're in. Sit this one out or pause?" with buttons *Skip next round* (`opt_out_next_round=1`), *Pause me* (`status='paused'`), or stay. Private, about the round, never a visible rejection.

**Feedback (3 person-neutral touchpoints):**
- *Session* — after a round, DM each participant: "Did you two connect?" (connected/not_yet → `pairs.status`) + optional "How valuable was this for you?" 1–5 → `pairs.value_rating`. About the experience, never the partner.
- *Starter* — 👍/👎 on each delivered starter → `starter_votes` upsert → recompute `conversation_starters.score`.
- *Product* — `/feedback` form → `feedback` table → surfaced in the organizer dashboard.

**Community:**
- A member can submit a question → `conversation_starters` with `source='community'`, scoped to their `circle_id`.
- One seeded starter type literally asks people to "come up with a question for the whole Circle."
- Wall posts (`circle_wall`): opt-in photo/highlight/question, per-item `visible`. Photo uploads go through `POST /api/wall` as `multipart/form-data` → `BUCKET.put` (enforce a size cap + image content-type allowlist), storing the R2 key; served back via `GET /api/wall/image/[id]` since R2 objects aren't public.

---

## 8. Security

- **Magic links:** `jose` HS256 token `{ sub: slackUserId, dest: '/me', jti, exp }`, ~15-min expiry, signed with `MAGIC_LINK_SECRET`. On verify: check signature + expiry, check `KV nonce:<jti>` unused then mark used (single-use), redirect to the signed `dest`, and set a signed **session cookie** (httpOnly, Secure, SameSite=Lax, ~30-min) carrying the identity.
- **Authorization is server-side from the verified identity on every mutating request** — never from client input. A participant can only edit their own rows; only a Circle's organizer can change that Circle. Editing a URL param or header changes nothing.
- **Slack requests:** verify `X-Slack-Signature` (v0 HMAC over the raw body + timestamp) on every `/api/slack/*`; reject stale timestamps.
- **Run routes:** require the `RUN_SECRET` header; reject otherwise.
- Store secrets only in Webflow Cloud Secrets; never log tokens.

---

## 9. Scheduling

No native cron on Webflow Cloud. Use scheduled **Slack Workflows** (Workflow Builder) with a "send a web request" step:
- A reminder workflow → `POST /api/rounds/remind` (lead-time before pairing).
- A pairing workflow → `POST /api/rounds/run`.

Each per-cadence workflow passes its `cadence` (e.g. `cadence=weekly`) in the body so only Circles on that cadence run; `manual` Circles never auto-pair and run only via an explicit `/sip run`. Both requests send the `RUN_SECRET` header. (If Webflow Cloud exposes Cloudflare Cron Triggers, that's an alternative — the Slack Workflow path works regardless.)

---

## 10. Brand

Implement from `DESIGN.md` (the office-coffee-corner pinboard concept):
- CSS custom properties for the full light + dark palette (kraft, mist, ink, pine, honey, poppy, sage, line); one global paper-grain overlay.
- Google Fonts: **Bricolage Grotesque** (display), **Hanken Grotesk** (UI/body), **Newsreader italic** (member intros and highlights only).
- Components: **Button** (pine; one poppy "stamp" button per screen), pinned index-card **Card**, rubber-**Stamp** state badge (replaces pills and emoji), stamped-ring **Avatar**, **PunchCard** for round history. Custom hand-drawn SVG icons in `src/components/icons/`.
- Follow the DESIGN.md anti-slop ban list: no cream + terracotta + serif, no Inter, no eyebrows, no monospace labels, no arrows in buttons, no emoji or stock icon packs.

---

## 11. Project structure

```
src/
  app/
    page.tsx                  # landing
    me/page.tsx
    history/page.tsx
    feedback/page.tsx
    wall/[circleId]/page.tsx
    dashboard/page.tsx
    api/
      slack/commands/route.ts
      slack/interactivity/route.ts
      slack/events/route.ts
      magic/verify/route.ts
      rounds/run/route.ts
      rounds/remind/route.ts
      circles/update/route.ts
      me/route.ts
      feedback/route.ts
      wall/route.ts
      wall/image/[id]/route.ts
      starters/vote/route.ts
  lib/
    db.ts            # D1 helpers
    slack.ts         # Web API client + raw-body signature verify + conversations.open
    auth.ts          # jose sign/verify, session cookie, authz guards
    pairing.ts       # matching algorithm
    env.ts           # typed bindings/secrets accessor
  components/        # Button, Card, Badge, Avatar, etc. (from DESIGN.md)
migrations/
  0001_init.sql      # the schema above
  0002_seed_starters.sql
wrangler.jsonc        # D1/KV/R2 bindings
webflow.json
```

---

## 12. Build order (phases)

1. **Foundations** — confirm the existing repo builds and auto-deploys; add D1/KV/R2 bindings; apply `0001_init.sql` (`wrangler d1 migrations apply`).
2. **Brand** — tokens + base components + landing page from `DESIGN.md`.
3. **Auth** — magic-link sign/verify (destination in token) + session cookie + authz guards (`lib/auth.ts`).
4. **Slack wiring** — Slack app (scopes `commands`, `chat:write`, `im:write`, `mpim:write`, `users:read`), raw-body signature verify, `/sip setup` (binds the invoking `channel_id`), `/sip join` → participant (resolves Circle from `channel_id`, errors clearly if none, fetches `display_name` via `users.info`); `/me` page. Deliver via `conversations.open` → `chat.postMessage`; the bot must be in a channel to post notices there.
5. **Pairing** — `lib/pairing.ts`, `/api/rounds/run`, Slack DM delivery, 3-second ack pattern.
6. **Scheduling** — `/api/rounds/remind`, pre-round skip/pause buttons; document the per-cadence Slack Workflow setup.
7. **Feedback + community** — session feedback, starter votes, `/feedback`, wall + community starters, R2 upload + serve route.
8. **Organizer dashboard** — `/dashboard` + `/api/circles/update` with the channel notice.
9. **Seed + test** — seed ~30 starters; end-to-end test with 2 Circles.

## 13. Acceptance criteria

1. The deployed URL serves the app; a schema migration runs against D1.
2. Landing renders with the brand fonts/colors; dark mode works.
3. A signed link logs you in and lands on its signed destination; a tampered, reused, or expired link is rejected.
4. `/sip join` creates exactly one participant per person per Circle; `/me` edits persist; joining in a channel with no Circle gives a helpful error.
5. Running a round writes a round + pairs, avoids last-2-round partners, handles an odd count, and DMs each pair their intros + 2 starters.
6. A reminder DM sets skip/pause before pairing; those people are excluded from the next round.
7. Session feedback writes to the pair; starter votes change `score`; product feedback lands in `feedback`.
8. The dashboard shows a Circle's participants, latest pairings, history, and feedback — read-only.
9. Starters seeded; a full 2-Circle round completes end to end.
10. A wall photo uploads to R2 and renders back via its serve route; a non-image or oversized upload is rejected.
11. An organizer cadence change updates the Circle and posts a notice to its Slack channel.

## 14. Assumptions / confirm during build

- Webflow Cloud exposes D1 (SQLite), KV, and R2 bindings to the app (the docs show a starter "with bindings").
- **How Webflow Cloud runs D1 migrations on deploy** — apply via `wrangler d1 migrations apply` in the meantime.
- No native cron → Slack Workflow is the scheduler (Enterprise Slack supports the webhook step).
- Slack group-DM (MPIM) vs. per-person DM for match delivery — group DM via `conversations.open` if the workspace allows bot-initiated MPIMs; otherwise DM each with the other's intro.
- `APP_BASE_URL` is set to the deployed domain so magic links resolve.
