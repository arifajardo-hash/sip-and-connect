// End-to-end check of the Slack flows with no real Slack.
// Starts a fake Slack API, sends correctly signed /sip requests to your running dev server, and checks the results.
// Usage: run `npm run dev` (port from APP_BASE_URL) in one terminal, then `npm run test:local` in another.
import { SignJWT } from "jose";
import crypto from "node:crypto";
import http from "node:http";
import { execSync } from "node:child_process";
import { readDevVars, root } from "./lib.mjs";
import { blockActionsBody, createSlackApi, eventBody, signHeaders, slashBody } from "./slack-sim.mjs";

const env = readDevVars();
const BASE = env.APP_BASE_URL?.replace(/\/+$/, "");
const MOCK = env.SLACK_API_URL?.replace(/\/+$/, "");
if (!BASE || !MOCK || !env.SLACK_SIGNING_SECRET || !env.SLACK_BOT_TOKEN) {
  console.error("Set APP_BASE_URL, SLACK_SIGNING_SECRET, SLACK_BOT_TOKEN and SLACK_API_URL (e.g. http://localhost:4010) in .dev.vars.");
  process.exit(1);
}
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(MOCK)) {
  console.error("SLACK_API_URL must point at localhost for this test. Refusing to run against anything else.");
  process.exit(1);
}

// ---- fake Slack (the shared simulator: same token check, error shapes and block ids as Slack) ----
const log = [];      // every call the app made since the last reset: { url, body }
const posted = [];   // every message the app posted, never reset: the source of truth for buttons
const creators = {}; // channel id -> creator; the first person to run setup in a channel is its creator unless a test sets one
const slackApi = createSlackApi({
  botToken: env.SLACK_BOT_TOKEN,
  strictChannels: false, // the test uses throwaway channel ids
  lookupUser: (id) => ({ name: "mm", display: "Maya", id, admin: id === "UADMIN" }),
  creatorOf: (ch) => creators[ch], // a channel the test never set up has no creator, so conversations.info says channel_not_found
  onCall: (e) => log.push({ url: e.url, body: e.body, status: e.status, response: e.response }),
  onPost: (m) => posted.push(m),
});
const mock = http.createServer(async (req, res) => { if (!(await slackApi.handle(req, res))) { res.statusCode = 404; res.end(); } });
await new Promise((r) => mock.listen(new URL(MOCK).port, r));

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rfetch = async (...a) => { for (let i = 0; i < 3; i++) { try { return await fetch(...a); } catch (e) { if (i === 2) throw e; } } };
const sign = (body, ts = Math.floor(Date.now() / 1000), sec = env.SLACK_SIGNING_SECRET) => signHeaders(sec, body, "application/x-www-form-urlencoded", ts);
let slowest = { ms: 0, what: "" }; // the slowest acknowledgement of any Slack-facing route
const timed = async (what, fn) => { const t0 = Date.now(); const r = await fn(); const ms = Date.now() - t0; if (ms > slowest.ms) slowest = { ms, what }; return { r, ms }; };
const CH = "CTEST" + crypto.randomBytes(3).toString("hex").toUpperCase();
const cmd = async (user, channel, text, name = "test-channel") => {
  log.length = 0;
  if (text === "setup" && !(channel in creators)) creators[channel] = user;
  const body = slashBody({ command: "/sip", text, userId: user, userName: "u", channelId: channel, channelName: name, responseUrl: MOCK + "/hooks/resp" });
  const { r, ms } = await timed("/sip " + text, () => rfetch(BASE + "/api/slack/commands", { method: "POST", headers: sign(body), body }));
  const ack = { status: r.status, ms, logAtAck: log.length };
  await sleep(1200); // the handler finishes after the ack
  return { status: r.status, ms, ack, log: [...log] };
};
const sql = (q) => JSON.parse(execSync(`npx wrangler d1 execute DB --local --json --command "${q}"`, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString())[0].results;

let failed = 0;
const ok = (label, cond, extra = "") => { console.log(cond ? "PASS" : "FAIL", label, cond ? "" : extra); if (!cond) failed++; };
const mintSession = async (user, dest = "/me") => {
  const token = await new SignJWT({ dest }).setProtectedHeader({ alg: "HS256" }).setSubject(user).setAudience("magic").setJti(crypto.randomUUID()).setIssuedAt().setExpirationTime("15m").sign(new TextEncoder().encode(env.MAGIC_LINK_SECRET));
  return (await rfetch(`${BASE}/api/magic/verify?token=${encodeURIComponent(token)}`, { redirect: "manual" })).headers.get("set-cookie")?.split(";")[0] ?? null;
};
const says = (o, re) => o.log.some((l) => re.test(l.body.text || ""));

try {
  await rfetch(BASE + "/link-expired").catch(() => { throw new Error(`Can't reach ${BASE}. Start the app first with: npm run dev`); });
  // A score is the sum of its votes. Normalise first, in case an earlier manual session left one out of step.
  sql("UPDATE conversation_starters SET score = COALESCE((SELECT SUM(value) FROM starter_votes WHERE starter_id = conversation_starters.id), 0)");

  // Slack signature rules
  const body = "text=setup&user_id=U1&channel_id=" + CH;
  ok("bad signature rejected", (await rfetch(BASE + "/api/slack/commands", { method: "POST", headers: sign(body, undefined, "wrong"), body })).status === 401);
  ok("stale timestamp rejected", (await rfetch(BASE + "/api/slack/commands", { method: "POST", headers: sign(body, Math.floor(Date.now() / 1000) - 3600), body })).status === 401);
  ok("unsigned rejected", (await rfetch(BASE + "/api/slack/commands", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body })).status === 401);
  const ev = JSON.stringify({ type: "url_verification", challenge: "abc123" });
  ok("events url_verification", (await (await rfetch(BASE + "/api/slack/events", { method: "POST", headers: { ...sign(ev), "content-type": "application/json" }, body: ev })).text()) === "abc123");

  // Setup and join
  let o = await cmd("U1", CH, "join"); ok("join with no Circle gives a helpful error", o.status === 200 && says(o, /setup/));
  o = await cmd("U1", CH, "setup"); ok("setup creates a Circle, announced in channel", o.log.some((l) => l.body.response_type === "in_channel"));
  const setupLink = (out) => out.log.find((l) => l.url.endsWith("chat.postMessage") && /\/api\/magic\/verify/.test(l.body.text || ""))?.body.text.match(/<(.+?)\|/)?.[1];
  const circleByCh = (ch) => sql(`SELECT id FROM circles WHERE slack_channel_id='${ch}'`)[0]?.id;
  let sl = setupLink(o); let slr = sl ? await rfetch(sl, { redirect: "manual" }) : null;
  ok("the first setup also DMs the creator the Circle's setup page", !!sl && slr.headers.get("location")?.endsWith(`/circle/${circleByCh(CH)}`), slr?.headers.get("location"));
  o = await cmd("U1", CH, "setup"); sl = setupLink(o); slr = sl ? await rfetch(sl, { redirect: "manual" }) : null;
  ok("setup again by the creator DMs the setup page and makes no second Circle", !!sl && slr.headers.get("location")?.endsWith(`/circle/${circleByCh(CH)}`) && sql(`SELECT count(*) n FROM circles WHERE slack_channel_id='${CH}'`)[0].n === 1);
  creators.CTESTADM = "UOWNER";
  o = await cmd("UNOPE", "CTESTADM", "setup", "admin-gate"); ok("setup by a non-admin is refused and names the creator", says(o, /admins/) && says(o, /UOWNER/) && !setupLink(o) && sql("SELECT count(*) n FROM circles WHERE slack_channel_id='CTESTADM'")[0].n === 0);
  o = await cmd("UADMIN", "CTESTADM", "setup", "admin-gate"); ok("a workspace admin can start a Circle in any channel", sql("SELECT count(*) n FROM circles WHERE slack_channel_id='CTESTADM'")[0].n === 1 && !!setupLink(o));
  o = await cmd("UNOPE", "CTESTADM", "setup", "admin-gate"); ok("a non-admin on an existing Circle is told it is already a Circle", says(o, /already/));
  o = await cmd("U9", CH, "setup"); ok("setup by someone else says it's already a Circle and DMs nothing", says(o, /already/) && !setupLink(o));
  o = await cmd("U2", CH, "join");
  const dmMsg = o.log.find((l) => l.url.endsWith("chat.postMessage"));
  ok("join DMs a magic link", !!dmMsg && /api\/magic\/verify\?token=/.test(dmMsg.body.text));
  await cmd("U2", CH, "join");
  ok("one participant after joining twice", sql(`SELECT count(*) AS n FROM participants WHERE slack_user_id='U2' AND circle_id=(SELECT id FROM circles WHERE slack_channel_id='${CH}')`)[0].n === 1);
  ok("display name comes from users.info", sql("SELECT display_name FROM participants WHERE slack_user_id='U2' ORDER BY opted_in_at DESC LIMIT 1")[0].display_name === "Maya");

  // Magic link, session, /me
  const link = dmMsg.body.text.match(/<(.+?)\|/)[1];
  let r = await rfetch(link, { redirect: "manual" });
  const cookie = r.headers.get("set-cookie")?.split(";")[0];
  ok("magic link sets a session and lands on /me", r.status === 303 && r.headers.get("location").endsWith("/me") && !!cookie);
  ok("magic link is single-use", (await rfetch(link, { redirect: "manual" })).headers.get("location")?.endsWith("/link-expired"));
  r = await rfetch(BASE + "/me", { redirect: "manual" }); const t0 = await r.text();
  ok("/me without a session redirects and shows no data", t0.includes("url=/link-expired") && !t0.includes("test-channel"));
  r = await rfetch(BASE + "/me", { headers: { cookie } });
  ok("/me with a session shows the Circle", r.status === 200 && (await r.text()).includes("test-channel"));

  const pid = sql(`SELECT id FROM participants WHERE slack_user_id='U2' AND circle_id=(SELECT id FROM circles WHERE slack_channel_id='${CH}')`)[0].id;
  const post = (b, c = cookie) => rfetch(BASE + "/api/me", { method: "POST", headers: { "content-type": "application/json", ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) });
  r = await post({ participantId: pid, intro: "Hello, I bake." });
  ok("/api/me saves an intro", r.status === 200 && sql(`SELECT intro FROM participants WHERE id='${pid}'`)[0].intro === "Hello, I bake.");
  r = await post({ participantId: pid, status: "paused", optOutNextRound: true });
  ok("/api/me pauses and skips", r.status === 200 && sql(`SELECT status FROM participants WHERE id='${pid}'`)[0].status === "paused");
  ok("/api/me without a session is 401", (await post({ participantId: pid, intro: "x" }, null)).status === 401);
  await cmd("U3", CH, "join");
  const u3 = sql(`SELECT id FROM participants WHERE slack_user_id='U3' AND circle_id=(SELECT id FROM circles WHERE slack_channel_id='${CH}')`)[0].id;
  r = await post({ participantId: u3, intro: "hijack" });
  ok("/api/me on someone else's row is 403 and changes nothing", r.status === 403 && sql(`SELECT intro FROM participants WHERE id='${u3}'`)[0].intro === "");
  ok("/api/me rejects an over-long intro", (await post({ participantId: pid, intro: "x".repeat(501) })).status === 400);
  ok("/api/me rejects non-JSON", (await rfetch(BASE + "/api/me", { method: "POST", headers: { "content-type": "text/plain", cookie }, body: "{}" })).status === 415);

  // More commands
  o = await cmd("U2", CH, "me"); ok("/sip me DMs a fresh link", o.log.some((l) => l.url.endsWith("chat.postMessage") && /verify/.test(l.body.text)));
  o = await cmd("U9", CH, "me"); ok("/sip me for a non-member says join first", says(o, /join/));
  o = await cmd("U2", CH, "wibble"); ok("an unknown command lists what works", says(o, /Here's what works/));
  for (const gone of ["history", "feedback", "wall", "dashboard", "pause", "resume", "run"]) {
    o = await cmd("U1", CH, gone); ok(`/sip ${gone} is gone: it lists what works`, says(o, /Here's what works/) && !o.log.some((l) => l.url.endsWith("chat.postMessage")));
  }

  // ---- Phase 5: pairing ----
  const { matchPeople, pickStarters } = await import("../src/lib/pairing.ts");
  const edges = (groups) => groups.flatMap((g) => g.flatMap((x, i) => g.slice(i + 1).map((y) => [x, y].sort().join("-"))));
  const recent = { a: ["b", "c"], b: ["a", "e"], c: ["d", "a"], d: ["c", "f"], e: ["f", "b"], f: ["e", "d"] };
  const old = new Set(edges([["a", "b"], ["c", "d"], ["e", "f"], ["a", "c"], ["b", "e"], ["d", "f"]]));
  let clean = true;
  for (let i = 0; i < 30; i++) if (edges(matchPeople(["a", "b", "c", "d", "e", "f"], recent)).some((e) => old.has(e))) clean = false;
  ok("matching avoids recent partners when it can", clean);
  const five = matchPeople(["a", "b", "c", "d", "e"]);
  ok("an odd count makes one trio", five.map((g) => g.length).sort().join() === "2,3" && new Set(five.flat()).size === 5);
  ok("three people make one trio, fewer than two make none", matchPeople(["a", "b", "c"]).length === 1 && matchPeople(["a", "b", "c"])[0].length === 3 && matchPeople(["a"]).length === 0);
  const cands = [{ id: "x", score: 5 }, { id: "y", score: 5 }, { id: "z", score: 1 }];
  ok("starters: not-recently-sent first, then score", pickStarters(cands, new Set(["x"])).map((c) => c.id).join() === "y,z");
  ok("starters: highest scores win when none are recent", new Set(pickStarters(cands, new Set()).map((c) => c.id)).size === 2 && pickStarters(cands, new Set()).every((c) => c.score === 5));

  const CHR = CH + "R", CHT = CH + "T";
  const circleId = (ch) => sql(`SELECT id FROM circles WHERE slack_channel_id='${ch}'`)[0]?.id;
  await cmd("UR1", CHR, "setup", "round-test");
  for (let i = 1; i <= 8; i++) await cmd("UR" + i, CHR, "join", "round-test");
  const RC = circleId(CHR);
  sql(`UPDATE participants SET intro='I bake bread' WHERE circle_id='${RC}'`);
  sql(`UPDATE participants SET intro='Hi <!channel> & co' WHERE circle_id='${RC}' AND slack_user_id='UR2'`);
  sql(`UPDATE participants SET status='paused' WHERE circle_id='${RC}' AND slack_user_id='UR7'`);
  sql(`UPDATE participants SET opt_out_next_round=1 WHERE circle_id='${RC}' AND slack_user_id='UR8'`);

  const run = (body, headers = {}) => rfetch(BASE + "/api/rounds/run", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const RS = { "x-run-secret": env.RUN_SECRET };
  ok("run without the secret is 401", (await run({ circleId: RC })).status === 401);
  ok("run with a wrong secret is 401", (await run({ circleId: RC }, { "x-run-secret": "nope" })).status === 401);
  ok("run for a manual cadence is refused", (await run({ cadence: "manual" }, RS)).status === 400);
  ok("run with no target is refused", (await run({}, RS)).status === 400);

  log.length = 0;
  let j = await (await run({ circleId: RC }, RS)).json();
  const res = j.results?.[0];
  ok("a round pairs six people into three groups", res?.status === "paired" && res.pairs === 3 && res.people === 6 && res.delivered === 3 && res.failed === 0, JSON.stringify(res));
  const pairsOf = (rid) => sql(`SELECT member_a_id a, member_b_id b FROM pairs WHERE round_id='${rid}'`);
  ok("round is written as paired", sql(`SELECT status FROM rounds WHERE id='${res.roundId}'`)[0].status === "paired");
  ok("every group gets two starters", sql(`SELECT count(*) n FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE round_id='${res.roundId}')`)[0].n === 6);
  ok("no starter is reused inside a round", sql(`SELECT count(DISTINCT starter_id) n FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE round_id='${res.roundId}')`)[0].n === 6);
  const outIds = sql(`SELECT id FROM participants WHERE circle_id='${RC}' AND slack_user_id IN ('UR7','UR8')`).map((x) => x.id);
  ok("paused and skipping people are left out", pairsOf(res.roundId).every((p) => !outIds.includes(p.a) && !outIds.includes(p.b)));
  ok("skip clears after the round, pause stays", sql(`SELECT opt_out_next_round o FROM participants WHERE circle_id='${RC}' AND slack_user_id='UR8'`)[0].o === 0 && sql(`SELECT status s FROM participants WHERE circle_id='${RC}' AND slack_user_id='UR7'`)[0].s === "paused");
  const posts = log.filter((l) => l.url.endsWith("chat.postMessage")).map((l) => l.body.text);
  ok("every person gets their own DM and no group chat is opened", posts.length === 6 && log.filter((l) => l.url.endsWith("conversations.open")).length === 6 && log.every((l) => !l.url.endsWith("conversations.open") || !String(l.body.users).includes(",")));
  ok("each DM mentions the partner, has their intro and two starters", posts.every((t) => /paired with <@UR\d>/.test(t) && /I bake bread|Hi &lt;!channel|Hasn't added/.test(t) && t.includes("A couple of things to get going") && (t.match(/^• /gm) || []).length === 2));
  ok("typed text is escaped so it can't ping or link", posts.some((t) => t.includes("&lt;!channel&gt; &amp; co")) && !posts.some((t) => t.includes("<!channel>")));

  const r1 = res.roundId;
  j = await (await run({ circleId: RC }, RS)).json(); const r2 = j.results[0].roundId;
  j = await (await run({ circleId: RC }, RS)).json(); const r3 = j.results[0].roundId;
  const e1 = new Set(edges(pairsOf(r1).map((p) => [p.a, p.b]))), e2 = new Set(edges(pairsOf(r2).map((p) => [p.a, p.b]))), e3 = edges(pairsOf(r3).map((p) => [p.a, p.b]));
  ok("round 2 avoids round 1 partners", ![...e2].some((e) => e1.has(e)));
  ok("round 3 avoids partners from rounds 1 and 2", !e3.some((e) => e1.has(e) || e2.has(e)));
  const st = (rid) => new Set(sql(`SELECT starter_id FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE round_id='${rid}')`).map((x) => x.starter_id));
  ok("recently sent starters are skipped", ![...st(r2)].some((x) => st(r1).has(x)) && ![...st(r3)].some((x) => st(r1).has(x) || st(r2).has(x)));

  // ---- Phase 6: reminders and buttons ----
  const remind = (body, headers = {}) => rfetch(BASE + "/api/rounds/remind", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  ok("remind without the secret is 401", (await remind({ circleId: RC })).status === 401);
  ok("remind for a manual cadence is refused", (await remind({ cadence: "manual" }, RS)).status === 400);
  log.length = 0;
  j = await (await remind({ circleId: RC, day: "Friday" }, RS)).json();
  const rem = log.filter((l) => l.url.endsWith("chat.postMessage") && l.body.blocks);
  ok("reminders go to every active person, not paused ones", j.results[0].status === "reminded" && j.results[0].sent === 7 && rem.length === 7, JSON.stringify(j.results[0]));
  ok("the reminder names the day", rem.every((l) => /Friday/.test(l.body.text)));
  const acts = (l) => l.body.blocks.find((b) => b.type === "actions").elements;
  ok("each reminder has skip, pause and stay buttons", rem.every((l) => acts(l).map((a) => a.action_id).join() === "skip_next,pause_me,stay_in"));
  const idOf = (u) => sql(`SELECT id FROM participants WHERE circle_id='${RC}' AND slack_user_id='${u}'`)[0].id;
  const stat = (u) => sql(`SELECT status s, opt_out_next_round o FROM participants WHERE circle_id='${RC}' AND slack_user_id='${u}'`)[0];
  // Two ways to click. `press` clicks a button the app really posted: action_id, block_id, value and the message
  // all come from the blocks it sent. `act` builds a FORGED click (hand-typed id and value) for the negative tests.
  const interact = async (user, element, message, blockId, sec) => {
    log.length = 0;
    const b = blockActionsBody({ userId: user, userName: "u", channelId: "D" + user, message, blockId, element, responseUrl: MOCK + "/hooks/resp" });
    const { r, ms } = await timed("button " + element.action_id, () => rfetch(BASE + "/api/slack/interactivity", { method: "POST", headers: sign(b, undefined, sec), body: b }));
    await sleep(1000);
    return { status: r.status, ms, hook: log.find((l) => l.url === "/hooks/resp")?.body };
  };
  const act = (user, action_id, value, sec) => interact(user, { type: "button", action_id, value, text: { type: "plain_text", text: action_id } }, { ts: "1700000000.000001", text: "", blocks: [] }, "forged", sec);
  const press = async (user, actionId, valueEndsWith, sec) => {
    for (let i = posted.length - 1; i >= 0; i--) {
      const m = posted[i];
      if (m.channel !== "D" + user || !m.blocks) continue;
      for (const blk of m.blocks) if (blk.type === "actions") for (const el of blk.elements) {
        if (el.action_id === actionId && (!valueEndsWith || String(el.value).endsWith(valueEndsWith))) return interact(user, el, { ts: m.ts, text: m.text, blocks: m.blocks }, blk.block_id, sec);
      }
    }
    throw new Error(`The app never posted a ${actionId} button to ${user}.`);
  };
  let a = await press("UR2", "skip_next");
  ok("Skip next round sets the skip and replaces the message", a.status === 200 && stat("UR2").o === 1 && a.hook?.replace_original === true && /sitting this round out/.test(a.hook.text), JSON.stringify(a));
  a = await press("UR2", "stay_in");
  ok("Keep me in undoes the skip", stat("UR2").o === 0 && /in for the next round/.test(a.hook?.text ?? ""));
  a = await press("UR3", "pause_me");
  ok("Pause me pauses", stat("UR3").s === "paused" && /break/.test(a.hook?.text ?? ""));
  a = await act("UR4", "pause_me", idOf("UR5"));
  ok("someone else's button changes nothing", stat("UR5").s === "active" && !a.hook);
  ok("a button with a bad signature is 401", (await press("UR2", "skip_next", undefined, "wrong")).status === 401 && stat("UR2").o === 0);

  // /sip run, trio, and the guards
  await cmd("UT1", CHT, "setup", "trio-test"); await cmd("UT2", CHT, "join", "trio-test"); await cmd("UT3", CHT, "join", "trio-test");
  const TC = circleId(CHT);
  const runVia = async (who, id = TC) => rfetch(BASE + "/api/circles/update", { method: "POST", headers: { "content-type": "application/json", cookie: who }, body: JSON.stringify({ circleId: id, runRound: true }) });
  const ut1 = await mintSession("UT1"), ut2 = await mintSession("UT2");
  ok("running a round is for organizers only", (await runVia(ut2)).status === 403 && sql(`SELECT count(*) n FROM rounds WHERE circle_id='${TC}'`)[0].n === 0);
  await cmd("UT1", CHT, "join", "trio-test");
  let rr = await (await runVia(ut1)).json();
  ok("a round pairs three people as a trio", rr.round?.status === "paired" && rr.round.pairs === 1 && rr.round.people === 3, JSON.stringify(rr));
  ok("the trio has a third member", sql(`SELECT member_c_id c FROM pairs WHERE circle_id='${TC}'`)[0].c !== null);
  sql(`UPDATE circles SET cadence='weekly' WHERE id='${TC}'`);
  if (sql("SELECT count(*) n FROM circles WHERE cadence='weekly'")[0].n === 1) {
    j = await (await run({ cadence: "weekly" }, RS)).json();
    ok("a cadence run skips a Circle that just ran", j.results.length === 1 && j.results[0].status === "ran_recently", JSON.stringify(j.results));
  } else console.log("SKIP cadence guard check (other weekly Circles exist locally)");
  sql(`UPDATE participants SET status='paused' WHERE circle_id='${TC}' AND slack_user_id IN ('UT2','UT3')`);
  rr = await (await runVia(ut1)).json(); ok("a round with fewer than two people says so", rr.round?.status === "not_enough", JSON.stringify(rr));
  sql(`UPDATE circles SET status='paused' WHERE id='${TC}'`);
  rr = await (await runVia(ut1)).json(); ok("a paused Circle does not run", rr.round?.status === "paused", JSON.stringify(rr));

  // ---- Phase 7: feedback, votes, wall ----
  const CHF = CH + "F", FN = "feedback-test";
  // A signed-in session for any Slack user, through the real magic-link route (same claims the app signs).
  const sessionFor = async (user) => mintSession(user, "/me");
  await cmd("UF1", CHF, "setup", FN);
  for (const u of ["UF1", "UF2", "UF3", "UF4"]) await cmd(u, CHF, "join", FN);
  const FC = circleId(CHF);
  sql(`UPDATE participants SET intro='I roast my own coffee' WHERE circle_id='${FC}'`);
  await (await run({ circleId: FC }, RS)).json();
  const fpairs = sql(`SELECT id, member_a_id a, member_b_id b FROM pairs WHERE circle_id='${FC}'`);
  const fslack = (pid) => sql(`SELECT slack_user_id u FROM participants WHERE id='${pid}'`)[0].u;
  const P1 = fpairs[0], M1 = fslack(P1.a), M2 = fslack(P1.b);
  const outsider = ["UF1", "UF2", "UF3", "UF4"].find((u) => u !== M1 && u !== M2);

  const fb = (body, headers = {}) => rfetch(BASE + "/api/rounds/feedback", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  ok("feedback route without the secret is 401", (await fb({ circleId: FC })).status === 401);
  ok("feedback route for a manual cadence is refused", (await fb({ cadence: "manual" }, RS)).status === 400);
  log.length = 0;
  j = await (await fb({ circleId: FC }, RS)).json();
  const asks = log.filter((l) => l.url.endsWith("chat.postMessage") && l.body.blocks);
  ok("feedback is asked of all four people, once per pair", j.results[0].status === "asked" && j.results[0].pairs === 2 && j.results[0].sent === 4 && asks.length === 4, JSON.stringify(j.results[0]));
  const ids = (l) => l.body.blocks.filter((b) => b.type === "actions").flatMap((b) => b.elements.map((e) => e.action_id));
  ok("the ask has connect buttons, 1-5 ratings and a vote on each starter", asks.every((l) => ["fb_connected", "fb_not_yet", "fb_rate_1", "fb_rate_5"].every((x) => ids(l).includes(x)) && ids(l).filter((x) => x === "vote_up").length === 2));
  ok("the ask names the partner and not a verdict", asks.every((l) => /manage to connect/.test(l.body.text)));
  log.length = 0;
  j = await (await fb({ circleId: FC }, RS)).json();
  ok("a second call asks nobody again", j.results[0].status === "nothing_due" && !log.some((l) => l.url.endsWith("chat.postMessage")), JSON.stringify(j.results[0]));

  let a2 = await press(M1, "fb_connected");
  const pr = () => sql(`SELECT status s, value_rating r FROM pairs WHERE id='${P1.id}'`)[0];
  ok("We connected sets the pair status and refreshes the message", pr().s === "connected" && a2.hook?.replace_original === true && Array.isArray(a2.hook.blocks) && /connected/.test(JSON.stringify(a2.hook.blocks)), JSON.stringify(a2.hook)?.slice(0, 200));
  a2 = await press(M1, "fb_rate_4");
  ok("a 1-5 rating is saved on the pair", pr().r === 4);
  a2 = await press(M2, "fb_not_yet");
  ok("Not yet sets not_yet", pr().s === "not_yet");
  a2 = await act(M1, "fb_rate_9", P1.id);
  ok("a rating outside 1-5 is ignored", pr().r === 4);
  a2 = await act(outsider, "fb_connected", P1.id);
  ok("someone outside the pair can't answer for it", pr().s === "not_yet" && !a2.hook);
  const starterOf = sql(`SELECT starter_id s FROM pair_starters WHERE pair_id='${P1.id}' ORDER BY starter_id`);
  const S1 = starterOf[0].s;
  const score = (id) => sql(`SELECT score FROM conversation_starters WHERE id='${id}'`)[0].score;
  const base = score(S1);
  await press(M1, "vote_up", `|${S1}`);
  ok("a starter vote is recorded and moves the score", score(S1) === base + 1);
  await press(M1, "vote_up", `|${S1}`);
  ok("voting twice counts once", score(S1) === base + 1);
  await press(M2, "vote_down", `|${S1}`);
  ok("another person's vote adds to the score", score(S1) === base);
  await press(M1, "vote_down", `|${S1}`);
  ok("changing a vote recomputes the score", score(S1) === base - 2);
  const notSent = sql(`SELECT id FROM conversation_starters WHERE id NOT IN (SELECT starter_id FROM pair_starters WHERE pair_id='${P1.id}') LIMIT 1`)[0].id;
  await act(M1, "vote_up", `${P1.id}|${notSent}`);
  ok("a starter that wasn't sent with the pair can't be voted on", score(notSent) === sql(`SELECT score FROM conversation_starters WHERE id='${notSent}'`)[0].score && sql(`SELECT count(*) n FROM starter_votes WHERE starter_id='${notSent}'`)[0].n === 0);

  // product feedback, history, web vote
  const ck = await sessionFor(M1);
  const postJson = (path, b, c) => rfetch(BASE + path, { method: "POST", headers: { "content-type": "application/json", ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) });
  ok("feedback without a session is 401", (await postJson("/api/feedback", { kind: "bug", text: "x" })).status === 401);
  ok("feedback with a bad kind is 400", (await postJson("/api/feedback", { kind: "meh", text: "x" }, ck)).status === 400);
  ok("empty feedback is 400", (await postJson("/api/feedback", { kind: "bug", text: "   " }, ck)).status === 400);
  ok("feedback is saved from the session identity", (await postJson("/api/feedback", { kind: "product_idea", text: "Let me pick my day", from_slack_id: "UEVIL" }, ck)).status === 201
    && sql(`SELECT from_slack_id f, status s FROM feedback WHERE text='Let me pick my day'`).every((x) => x.f === M1 && x.s === "new"));
  ok("/me has the feedback modal (a dialog and the button that opens it)", (await (await rfetch(BASE + "/me", { headers: { cookie: ck } })).text()).includes("<dialog"));
  ok("the old /feedback and /history pages are gone", (await rfetch(BASE + "/feedback", { headers: { cookie: ck } })).status === 404 && (await rfetch(BASE + "/history", { headers: { cookie: ck } })).status === 404);
  const ch2 = await sessionFor(M1);
  const hist = await (await rfetch(BASE + "/me", { headers: { cookie: ch2 } })).text();
  ok("/me shows your own rounds and their starters", /Good one/.test(hist) && hist.includes(S1));
  const hist2 = await (await rfetch(BASE + "/me", { headers: { cookie: await sessionFor(outsider) } })).text();
  ok("/me doesn't show someone else's pair starters", !hist2.includes(S1));
  ok("web vote works for a starter you were sent", (await postJson("/api/starters/vote", { starterId: S1, value: 1 }, ch2)).status === 200 && score(S1) === base);
  ok("web vote for a starter you weren't sent is 403", (await postJson("/api/starters/vote", { starterId: notSent, value: 1 }, ch2)).status === 403);
  ok("web vote with a bad value is 400", (await postJson("/api/starters/vote", { starterId: S1, value: 5 }, ch2)).status === 400);

  // wall
  const cw = await sessionFor(M1);
  const wallPage = await (await rfetch(BASE + `/wall/${FC}`, { headers: { cookie: cw } })).text();
  ok("the wall page renders for a member", wallPage.includes("feedback-test"));
  const ck2 = await sessionFor("UOUT2");
  ok("the wall page is closed to non-members", (await (await rfetch(BASE + `/wall/${FC}`, { headers: { cookie: ck2 } })).text()).includes("for members"));
  const form = (fields, file) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); if (file) f.set("photo", file); return f; };
  const wpost = (f, c = cw) => rfetch(BASE + "/api/wall", { method: "POST", headers: c ? { cookie: c } : {}, body: f });
  ok("a wall post needs a session", (await wpost(form({ circleId: FC, type: "highlight", text: "hi" }), null)).status === 401);
  ok("a non-member can't post", (await wpost(form({ circleId: FC, type: "highlight", text: "hi" }), ck2)).status === 403);
  ok("an empty highlight is rejected", (await wpost(form({ circleId: FC, type: "highlight", text: "" }))).status === 400);
  ok("a highlight posts", (await wpost(form({ circleId: FC, type: "highlight", text: "We shipped the thing" }))).status === 201);
  ok("a question can join the starters", (await wpost(form({ circleId: FC, type: "question", text: "What would you cook for a stranger?", asStarter: "on" }))).status === 201
    && sql(`SELECT source s, circle_id c, author_slack_id a FROM conversation_starters WHERE text='What would you cook for a stranger?'`).every((x) => x.s === "community" && x.c === FC && x.a === M1));
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137]);
  let up = await wpost(form({ circleId: FC, type: "photo", text: "Our setup" }, new File([png], "a.png", { type: "image/png" })));
  const upj = await up.json().catch(() => ({}));
  ok("a PNG uploads to R2", up.status === 201 && !!upj.id, JSON.stringify(upj));
  const img = await rfetch(BASE + `/api/wall/image/${upj.id}`, { headers: { cookie: cw } });
  const imgBytes = new Uint8Array(await img.arrayBuffer());
  ok("the photo is served back with its type", img.status === 200 && img.headers.get("content-type") === "image/png" && img.headers.get("x-content-type-options") === "nosniff" && imgBytes.length === png.length);
  ok("the photo isn't served without a session", (await rfetch(BASE + `/api/wall/image/${upj.id}`)).status === 401);
  ok("the photo isn't served to a non-member", (await rfetch(BASE + `/api/wall/image/${upj.id}`, { headers: { cookie: ck2 } })).status === 404);
  ok("a text file named .png is rejected", (await wpost(form({ circleId: FC, type: "photo" }, new File([new TextEncoder().encode("not an image at all")], "a.png", { type: "image/png" })))).status === 415);
  ok("a non-image type is rejected", (await wpost(form({ circleId: FC, type: "photo" }, new File([png], "a.gif", { type: "image/gif" })))).status === 415);
  ok("a PNG labelled as JPEG is rejected", (await wpost(form({ circleId: FC, type: "photo" }, new File([png], "a.jpg", { type: "image/jpeg" })))).status === 415);
  const big = new Uint8Array(5 * 1024 * 1024 + 10); big.set(png);
  ok("an oversize photo is rejected", (await wpost(form({ circleId: FC, type: "photo" }, new File([big], "big.png", { type: "image/png" })))).status === 413);
  ok("the page lists the posts", (await (await rfetch(BASE + `/wall/${FC}`, { headers: { cookie: cw } })).text()).includes("We shipped the thing"));
  ok("someone else can't take down your post", (await postJson("/api/wall", { hide: upj.id }, await sessionFor(["UF2", "UF3", "UF4"].find((u) => u !== M1)))).status === 403);
  ok("you can take down your own photo, and it's gone", (await postJson("/api/wall", { hide: upj.id }, cw)).status === 200 && (await rfetch(BASE + `/api/wall/image/${upj.id}`, { headers: { cookie: cw } })).status === 404);

  // ---- Phase 8: organizer dashboard ----
  const dOrg = await sessionFor("UF1");
  const dMem = await sessionFor("UF2");
  const dPage = await (await rfetch(BASE + "/dashboard", { headers: { cookie: dOrg } })).text();
  ok("the Circles list shows the Circle and a link to its setup page", dPage.includes("feedback-test") && dPage.includes(`/circle/${FC}`) && dPage.includes(" in"));
  const cPage = await (await rfetch(BASE + `/circle/${FC}`, { headers: { cookie: dOrg } })).text();
  ok("a Circle's setup page shows its people and the latest round", cPage.includes("feedback-test") && cPage.includes("Latest round") && cPage.includes("Who") && cPage.includes("Settings"));
  ok("a Circle's setup page shows feedback from its own members", cPage.includes("Let me pick my day"));
  ok("a Circle's setup page links to all your Circles", cPage.includes('href="/dashboard"'));
  ok("a member who isn't an organizer sees no Circles", (await (await rfetch(BASE + "/dashboard", { headers: { cookie: dMem } })).text()).includes("No Circles to run yet"));
  const nope = await (await rfetch(BASE + `/circle/${FC}`, { headers: { cookie: dMem } })).text();
  ok("a non-organizer can't open a Circle's setup page", /organizers/.test(nope) && !nope.includes("Latest round") && !nope.includes("Let me pick my day"));
  ok("a made-up Circle id looks the same as someone else's", (await (await rfetch(BASE + "/circle/not-a-circle", { headers: { cookie: dOrg } })).text()).includes("organizers"));
  ok("the setup page without a session redirects", (await (await rfetch(BASE + `/circle/${FC}`, { redirect: "manual" })).text()).includes("url=/link-expired"));
  ok("the dashboard without a session redirects", (await (await rfetch(BASE + "/dashboard", { redirect: "manual" })).text()).includes("url=/link-expired"));

  const upd = (b, c) => postJson("/api/circles/update", b, c);
  ok("update without a session is 401", (await upd({ circleId: FC, cadence: "weekly" })).status === 401);
  ok("update by a non-organizer is 403 and changes nothing", (await upd({ circleId: FC, cadence: "weekly" }, dMem)).status === 403 && sql(`SELECT cadence c FROM circles WHERE id='${FC}'`)[0].c === "manual");
  ok("a body that names an organizer is ignored", (await upd({ circleId: FC, cadence: "weekly", organizer_slack_ids: '["UF2"]', slackUserId: "UF1" }, dMem)).status === 403);
  ok("update rejects a bad cadence", (await upd({ circleId: FC, cadence: "daily" }, dOrg)).status === 400);
  ok("update rejects a bad status", (await upd({ circleId: FC, status: "gone" }, dOrg)).status === 400);
  ok("update with nothing to change is 400", (await upd({ circleId: FC }, dOrg)).status === 400);
  ok("update for a missing Circle is 403 for everyone", (await upd({ circleId: "nope", cadence: "weekly" }, dOrg)).status === 403);
  ok("update rejects non-JSON", (await rfetch(BASE + "/api/circles/update", { method: "POST", headers: { "content-type": "text/plain", cookie: dOrg }, body: "{}" })).status === 415);

  log.length = 0;
  let ur = await upd({ circleId: FC, cadence: "weekly" }, dOrg); let uj = await ur.json();
  const notice = log.find((l) => l.url.endsWith("chat.postMessage") && l.body.channel === CHF);
  ok("an organizer can change the cadence", ur.status === 200 && uj.changed === true && sql(`SELECT cadence c FROM circles WHERE id='${FC}'`)[0].c === "weekly", JSON.stringify(uj));
  ok("a cadence change posts a notice in the Circle's channel", !!notice && /weekly/.test(notice.body.text) && uj.noticed === true, JSON.stringify(log.map((l) => l.url)));
  log.length = 0;
  uj = await (await upd({ circleId: FC, cadence: "weekly" }, dOrg)).json();
  ok("setting the same cadence changes nothing and posts nothing", uj.changed === false && !log.some((l) => l.url.endsWith("chat.postMessage")));
  log.length = 0;
  await upd({ circleId: FC, status: "paused" }, dOrg);
  ok("pausing the Circle posts a notice and stops rounds", sql(`SELECT status s FROM circles WHERE id='${FC}'`)[0].s === "paused" && log.some((l) => l.body.channel === CHF && /break/.test(l.body.text || "")));
  uj = await (await upd({ circleId: FC, runRound: true }, dOrg)).json();
  ok("a paused Circle won't run a round", uj.round?.status === "paused", JSON.stringify(uj));
  log.length = 0;
  await upd({ circleId: FC, status: "active" }, dOrg);
  ok("turning it back on posts a notice", log.some((l) => l.body.channel === CHF && /back/.test(l.body.text || "")));
  const before = sql(`SELECT count(*) n FROM rounds WHERE circle_id='${FC}'`)[0].n;
  uj = await (await upd({ circleId: FC, runRound: true }, dOrg)).json();
  ok("an organizer can run a round from the dashboard", uj.round?.status === "paired" && sql(`SELECT count(*) n FROM rounds WHERE circle_id='${FC}'`)[0].n === before + 1, JSON.stringify(uj));
  ok("a non-organizer can't run a round", (await upd({ circleId: FC, runRound: true }, dMem)).status === 403);

  // ---- Phase 9: seed data and two Circles, end to end ----
  const seed = sql("SELECT count(*) n, sum(active) a FROM conversation_starters WHERE source='seed'")[0];
  ok("30 seed starters are loaded and active", seed.n >= 30 && seed.a === seed.n, JSON.stringify(seed));
  ok("one starter asks for a question for the whole Circle", sql("SELECT count(*) n FROM conversation_starters WHERE source='seed' AND text LIKE '%whole Circle%'")[0].n >= 1);

  const CHA = CH + "A", CHB = CH + "B";
  const A = ["UEA1", "UEA2", "UEA3", "UEA4", "UEX"], B = ["UEB1", "UEB2", "UEB3", "UEB4", "UEX"]; // UEX is in both Circles
  await cmd("UEA1", CHA, "setup", "circle-a"); await cmd("UEB1", CHB, "setup", "circle-b");
  for (const u of A.slice(1)) await cmd(u, CHA, "join", "circle-a");
  await cmd("UEA1", CHA, "join", "circle-a");
  for (const u of B.slice(1)) await cmd(u, CHB, "join", "circle-b");
  await cmd("UEB1", CHB, "join", "circle-b");
  const IA = circleId(CHA), IB = circleId(CHB);
  const count = (id) => sql(`SELECT count(*) n FROM participants WHERE circle_id='${id}'`)[0].n;
  ok("two Circles, five people each, one person in both", count(IA) === 5 && count(IB) === 5 && sql("SELECT count(*) n FROM participants WHERE slack_user_id='UEX'")[0].n === 2);
  sql(`UPDATE participants SET intro='Loves a slow morning' WHERE circle_id IN ('${IA}','${IB}')`);

  // A community question in Circle A joins A's starters only.
  const wa = await sessionFor("UEA2");
  const qf = new FormData(); qf.set("circleId", IA); qf.set("type", "question"); qf.set("text", "Which book would you hand to a stranger?"); qf.set("asStarter", "on");
  ok("a community question is posted in Circle A", (await rfetch(BASE + "/api/wall", { method: "POST", headers: { cookie: wa }, body: qf })).status === 201);
  const cs = sql(`SELECT id FROM conversation_starters WHERE text='Which book would you hand to a stranger?'`)[0].id;

  // Reminders, then a round in each Circle.
  log.length = 0;
  const ra = await (await remind({ circleId: IA, day: "Friday" }, RS)).json(); const rb = await (await remind({ circleId: IB, day: "Friday" }, RS)).json();
  ok("reminders go to everyone in both Circles", ra.results[0].sent === 5 && rb.results[0].sent === 5, JSON.stringify([ra, rb]));
  log.length = 0;
  const x1 = await (await run({ circleId: IA }, RS)).json(); const x2 = await (await run({ circleId: IB }, RS)).json();
  ok("both Circles pair, as a pair and a trio", x1.results[0].status === "paired" && x2.results[0].status === "paired" && x1.results[0].pairs === 2 && x2.results[0].pairs === 2, JSON.stringify([x1, x2]));
  const matches = log.filter((l) => l.url.endsWith("chat.postMessage") && /paired with/.test(l.body.text || ""));
  ok("everyone got their own DM: 10 people, no group chats", matches.length === 10 && !log.some((l) => l.url.endsWith("conversations.open") && String(l.body.users).includes(",")), String(matches.length));
  ok("every match DM has an intro and exactly two starters", matches.every((l) => /Loves a slow morning/.test(l.body.text) && (l.body.text.match(/^• /gm) || []).length === 2));

  const groupsOf = (id) => sql(`SELECT id, member_a_id a, member_b_id b, member_c_id c FROM pairs WHERE circle_id='${id}'`);
  const circleOf = (pid) => sql(`SELECT circle_id c FROM participants WHERE id='${pid}'`)[0].c;
  const sameCircle = (id) => groupsOf(id).every((g) => [g.a, g.b, g.c].filter(Boolean).every((m) => circleOf(m) === id));
  ok("nobody is paired outside their own Circle", sameCircle(IA) && sameCircle(IB));
  const seen = (id) => groupsOf(id).flatMap((g) => [g.a, g.b, g.c].filter(Boolean));
  ok("each person is in exactly one group per Circle", new Set(seen(IA)).size === 5 && seen(IA).length === 5 && new Set(seen(IB)).size === 5 && seen(IB).length === 5);
  ok("the shared person is paired once in each Circle", sql(`SELECT count(*) n FROM pairs p JOIN participants x ON x.id IN (p.member_a_id, p.member_b_id, p.member_c_id) WHERE x.slack_user_id='UEX'`)[0].n === 2);
  ok("every group has two starters", groupsOf(IA).concat(groupsOf(IB)).every((g) => sql(`SELECT count(*) n FROM pair_starters WHERE pair_id='${g.id}'`)[0].n === 2));
  ok("Circle A's own question never reaches Circle B", sql(`SELECT count(*) n FROM pair_starters ps JOIN pairs p ON p.id = ps.pair_id WHERE ps.starter_id='${cs}' AND p.circle_id='${IB}'`)[0].n === 0);

  // Feedback and votes in both Circles.
  log.length = 0;
  const fa = await (await fb({ circleId: IA }, RS)).json(); const fbb = await (await fb({ circleId: IB }, RS)).json();
  ok("feedback is asked in both Circles", fa.results[0].sent === 5 && fbb.results[0].sent === 5, JSON.stringify([fa, fbb]));
  const gA = groupsOf(IA)[0], uA = sql(`SELECT slack_user_id u FROM participants WHERE id IN ('${gA.a}','${gA.b}') AND slack_user_id <> 'UEX' LIMIT 1`)[0].u; // not UEX: they are in both Circles, so their newest DM could be Circle B's
  await press(uA, "fb_connected"); await press(uA, "fb_rate_5");
  const stA = sql(`SELECT starter_id s FROM pair_starters WHERE pair_id='${gA.id}'`)[0].s;
  const sc0 = score(stA); await press(uA, "vote_up", `|${stA}`);
  ok("an answer in Circle A lands on A's pair and moves the score", sql(`SELECT status s, value_rating r FROM pairs WHERE id='${gA.id}'`)[0].s === "connected" && score(stA) === sc0 + 1);
  const gB = groupsOf(IB)[0];
  ok("Circle B's pair is untouched", sql(`SELECT status s, value_rating r FROM pairs WHERE id='${gB.id}'`)[0].s === "sent" && sql(`SELECT value_rating r FROM pairs WHERE id='${gB.id}'`)[0].r === null);
  ok("someone from Circle B can't answer for Circle A's pair", (await act("UEB2", "fb_not_yet", gA.id)).hook === undefined && sql(`SELECT status s FROM pairs WHERE id='${gA.id}'`)[0].s === "connected");

  // Each organizer sees their own Circle and nothing of the other.
  const dA = await sessionFor("UEA1"), dB = await sessionFor("UEB1");
  const pgA = await (await rfetch(BASE + `/circle/${IA}`, { headers: { cookie: dA } })).text(), pgB = await (await rfetch(BASE + `/circle/${IB}`, { headers: { cookie: dB } })).text();
  const listA = await (await rfetch(BASE + "/dashboard", { headers: { cookie: dA } })).text();
  ok("an organizer's Circles list shows their Circle and not the other", listA.includes("circle-a") && !listA.includes("circle-b"));
  ok("each organizer's setup page is their own Circle's", pgA.includes("circle-a") && !pgA.includes("circle-b") && pgB.includes("circle-b") && !pgB.includes("circle-a"));
  ok("an organizer can't open the other Circle's setup page", !(await (await rfetch(BASE + `/circle/${IB}`, { headers: { cookie: dA } })).text()).includes("Latest round"));
  ok("the dashboard shows the latest round and a connected group", /Latest round/.test(pgA) && /Met/.test(pgA));
  ok("a Circle B organizer can't change Circle A", (await upd({ circleId: IA, cadence: "weekly" }, dB)).status === 403);

  // A second round in Circle A pairs everyone again and uses fresh starters.
  sql(`UPDATE rounds SET created_at='2020-01-01T00:00:00.000Z' WHERE circle_id='${IA}'`);
  const x3 = await (await run({ circleId: IA }, RS)).json();
  const startersOf = (rid) => new Set(sql(`SELECT starter_id s FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE round_id='${rid}')`).map((r) => r.s));
  const s1 = startersOf(x1.results[0].roundId), s2 = startersOf(x3.results[0].roundId);
  ok("a second round pairs all five again", x3.results[0].status === "paired" && x3.results[0].people === 5, JSON.stringify(x3));
  ok("the second round's starters are all fresh", s2.size === 4 && ![...s2].some((x) => s1.has(x)));

  // ---- /me is the hub: every Circle, per-Circle pause and skip, wall links, who you have met ----
  const hubX = await sessionFor("UEX"), hubA = await sessionFor("UEA1");
  const pageX = await (await rfetch(BASE + "/me", { headers: { cookie: hubX } })).text();
  ok("/me lists every Circle the person is in", pageX.includes("circle-a") && pageX.includes("circle-b"));
  ok("/me links to the wall of each Circle", pageX.includes(`/wall/${IA}`) && pageX.includes(`/wall/${IB}`));
  ok("/me has a Pause and a Skip button for each Circle", (pageX.match(/Pause me/g) || []).length === 2 && (pageX.match(/Skip next round/g) || []).length === 2);
  ok("/me shows the Circle setup link only to organizers", !pageX.includes("Circle setup") && (await (await rfetch(BASE + "/me", { headers: { cookie: hubA } })).text()).includes(`/circle/${IA}`));
  ok("/me has the feedback modal (a dialog and the button that opens it)", pageX.includes("<dialog") && pageX.includes("Got an idea? A bug?"));
  const partnerNames = sql(`SELECT DISTINCT o.display_name n FROM pairs p JOIN participants x ON x.id IN (p.member_a_id, p.member_b_id, p.member_c_id) JOIN participants o ON o.id IN (p.member_a_id, p.member_b_id, p.member_c_id) AND o.id <> x.id WHERE x.slack_user_id='UEX'`).map((r) => String(r.n).replace(/&/g, "&amp;"));
  ok("/me lists who you have been paired with, in full", pageX.includes("Who you") && /\d+ rounds?, \d+ where you connected/.test(pageX.replace(/<!-- -->/g, "")) && /Brewing|Met/.test(pageX) && partnerNames.some((n) => pageX.includes(n)));
  const px = sql(`SELECT id, circle_id FROM participants WHERE slack_user_id='UEX'`);
  const xa = px.find((r) => r.circle_id === IA).id, xb = px.find((r) => r.circle_id === IB).id;
  const mePost = (b) => rfetch(BASE + "/api/me", { method: "POST", headers: { "content-type": "application/json", cookie: hubX }, body: JSON.stringify(b) });
  await mePost({ participantId: xa, status: "paused" });
  await mePost({ participantId: xb, optOutNextRound: true });
  const rx = sql(`SELECT circle_id, status, opt_out_next_round o FROM participants WHERE slack_user_id='UEX'`);
  ok("pausing in one Circle leaves the other alone", rx.find((r) => r.circle_id === IA).status === "paused" && rx.find((r) => r.circle_id === IB).status === "active");
  ok("skipping in one Circle leaves the other alone", rx.find((r) => r.circle_id === IB).o === 1 && rx.find((r) => r.circle_id === IA).o === 0);
  await mePost({ participantId: xa, status: "active" });
  await mePost({ participantId: xb, optOutNextRound: false });

  // ---- Profile photo ----
  const fdPhoto = (file) => { const f = new FormData(); f.set("photo", file); return f; };
  const upPhoto = (cookie, fd) => rfetch(BASE + "/api/profile", { method: "POST", headers: cookie ? { cookie } : {}, body: fd });
  const getPhoto = (cookie, who = "UEX") => rfetch(BASE + `/api/profile/photo/${who}`, { headers: cookie ? { cookie } : {} });
  const pngFile = () => new File([png], "me.png", { type: "image/png" });
  ok("a photo upload needs a session", (await upPhoto(null, fdPhoto(pngFile()))).status === 401);
  ok("a non-image is rejected", (await upPhoto(hubX, fdPhoto(new File(["hello there"], "a.png", { type: "image/png" })))).status === 415);
  ok("a PNG labelled as JPEG is rejected", (await upPhoto(hubX, fdPhoto(new File([png], "a.jpg", { type: "image/jpeg" })))).status === 415);
  const bigPng = new Uint8Array(5 * 1024 * 1024 + 16); bigPng.set(png);
  ok("an oversize photo is rejected", (await upPhoto(hubX, fdPhoto(new File([bigPng], "big.png", { type: "image/png" })))).status === 413);
  ok("a real PNG uploads", (await upPhoto(hubX, fdPhoto(pngFile()))).status === 200);
  const key1 = sql("SELECT photo_key k FROM profiles WHERE slack_user_id='UEX'")[0]?.k;
  ok("the photo is filed under the signed-in person", !!key1 && key1.startsWith("profile/UEX/"));
  let gp = await getPhoto(hubX);
  ok("you can see your own photo", gp.status === 200 && gp.headers.get("content-type") === "image/png" && gp.headers.get("x-content-type-options") === "nosniff");
  ok("someone in the same Circle can see it", (await getPhoto(hubA)).status === 200);
  ok("someone who shares no Circle can't see it", (await getPhoto(await sessionFor("UOUT2"))).status === 404);
  ok("a photo without a session is 401", (await getPhoto(null)).status === 401);
  ok("/me shows your photo", (await (await rfetch(BASE + "/me", { headers: { cookie: hubX } })).text()).includes("/api/profile/photo/UEX"));
  ok("a Circle's setup page shows members' photos to its organizer", (await (await rfetch(BASE + `/circle/${IA}`, { headers: { cookie: hubA } })).text()).includes("/api/profile/photo/UEX"));
  ok("a new photo replaces the old one", (await upPhoto(hubX, fdPhoto(pngFile()))).status === 200 && sql("SELECT count(*) n FROM profiles WHERE slack_user_id='UEX'")[0].n === 1 && sql("SELECT photo_key k FROM profiles WHERE slack_user_id='UEX'")[0].k !== key1);
  ok("removing it needs a session", (await postJson("/api/profile", { remove: true }, null)).status === 401);
  ok("you can remove your photo", (await postJson("/api/profile", { remove: true }, hubX)).status === 200 && (await getPhoto(hubX)).status === 404);
  ok("/me has no photo after removing it", !(await (await rfetch(BASE + "/me", { headers: { cookie: hubX } })).text()).includes("/api/profile/photo/UEX"));

  // ---- Phase 10: the stand-in behaves like Slack, and the app copes when Slack doesn't ----
  const fields = new URLSearchParams(slashBody({ userId: "U1", userName: "u", channelId: "C1", channelName: "c", responseUrl: MOCK + "/hooks/x" }));
  ok("a slash command carries Slack's full field set", ["token", "team_id", "team_domain", "channel_id", "channel_name", "user_id", "user_name", "command", "text", "api_app_id", "is_enterprise_install", "response_url", "trigger_id"].every((k) => fields.has(k)) && fields.get("command") === "/sip");
  const realMsg = posted.findLast((m) => m.blocks?.some((b) => b.type === "actions"));
  const realBlock = realMsg.blocks.find((b) => b.type === "actions");
  const sentPayload = JSON.parse(new URLSearchParams(blockActionsBody({ userId: "U1", userName: "u", channelId: realMsg.channel, message: realMsg, blockId: realBlock.block_id, element: realBlock.elements[0], responseUrl: MOCK + "/hooks/x" })).get("payload"));
  ok("a button click has Slack's block_actions shape", ["type", "user", "api_app_id", "container", "trigger_id", "team", "channel", "message", "response_url", "actions"].every((k) => k in sentPayload)
    && sentPayload.type === "block_actions" && ["action_id", "block_id", "value", "type", "action_ts"].every((k) => k in sentPayload.actions[0]) && sentPayload.container.message_ts === realMsg.ts);
  ok("the button in a click is the one the app posted", sentPayload.actions[0].action_id === realBlock.elements[0].action_id && sentPayload.actions[0].value === realBlock.elements[0].value && sentPayload.actions[0].block_id === realBlock.block_id);
  ok("every block the app posted was given a block_id, as Slack does", posted.filter((m) => m.blocks).every((m) => m.blocks.every((b) => b.block_id)));
  ok("every message the app posted has a Slack-style ts", posted.every((m) => /^\d+\.\d{6}$/.test(m.ts)));

  const direct = async (headers, body, path = "/chat.postMessage") => (await fetch(MOCK + path, { method: "POST", headers, body })).json();
  const good = { "content-type": "application/json", authorization: `Bearer ${env.SLACK_BOT_TOKEN}` };
  ok("Slack API: a wrong token is invalid_auth", (await direct({ "content-type": "application/json", authorization: "Bearer not-the-token" }, "{}")).error === "invalid_auth");
  ok("Slack API: no token is not_authed", (await direct({ "content-type": "application/json" }, "{}")).error === "not_authed");
  ok("Slack API: a bad content type is invalid_post_type", (await direct({ "content-type": "text/html", authorization: good.authorization }, "x")).error === "invalid_post_type");
  ok("Slack API: an unknown method is unknown_method", (await direct(good, "{}", "/nope.method")).error === "unknown_method");
  const okPost = await direct(good, JSON.stringify({ channel: "DUEA1", text: "hi" }));
  ok("Slack API: a good call returns a ts and the message", okPost.ok === true && /^\d+\.\d{6}$/.test(okPost.ts) && okPost.channel === "DUEA1" && okPost.message?.text === "hi");

  // Events API
  const evBody = eventBody({ type: "app_home_opened", user: "UEA1", channel: "DUEA1", tab: "home" });
  const evSigned = signHeaders(env.SLACK_SIGNING_SECRET, evBody, "application/json");
  const evT = await timed("event_callback", () => rfetch(BASE + "/api/slack/events", { method: "POST", headers: evSigned, body: evBody }));
  ok("an event_callback envelope is acknowledged with 200 inside 3 seconds", evT.r.status === 200 && evT.ms < 3000, String(evT.ms));
  ok("an unsigned event is refused", (await rfetch(BASE + "/api/slack/events", { method: "POST", headers: { "content-type": "application/json" }, body: evBody })).status === 401);
  const vb = eventBody("url_verification", { challenge: "chal-123" });
  const vt = await timed("url_verification", () => rfetch(BASE + "/api/slack/events", { method: "POST", headers: signHeaders(env.SLACK_SIGNING_SECRET, vb, "application/json"), body: vb }));
  ok("url_verification echoes the challenge", (await vt.r.text()) === "chal-123");

  // When Slack says no: the app should degrade, never crash.
  slackApi.inject({ method: "conversations.open", error: "user_not_found", times: 99, match: (b) => b.users === "UEB2" });
  let er = await (await run({ circleId: IB }, RS)).json();
  slackApi.clearRules();
  ok("user_not_found for one person fails only their group", er.results[0].status === "paired" && er.results[0].failed === 1 && er.results[0].delivered === 1, JSON.stringify(er.results[0]));
  slackApi.addChannel({ id: CHA, name: "circle-a", botIn: false });
  uj = await (await upd({ circleId: IA, cadence: "weekly" }, dA)).json();
  ok("not_in_channel: the change saves and the page is told the notice failed", uj.changed === true && uj.noticed === false && sql(`SELECT cadence c FROM circles WHERE id='${IA}'`)[0].c === "weekly", JSON.stringify(uj));
  slackApi.setBotInChannel(CHA, true);
  slackApi.inject({ method: "chat.postMessage", error: "channel_not_found", times: 1, match: (b) => b.channel === CHA });
  uj = await (await upd({ circleId: IA, cadence: "biweekly" }, dA)).json();
  ok("channel_not_found: the change saves and the page is told the notice failed", uj.changed === true && uj.noticed === false && sql(`SELECT cadence c FROM circles WHERE id='${IA}'`)[0].c === "biweekly", JSON.stringify(uj));
  slackApi.clearRules();

  slackApi.inject({ method: "chat.postMessage", error: "ratelimited", times: 1, retryAfter: 1 });
  log.length = 0;
  await cmd("UEA2", CHA, "me", "circle-a");
  await sleep(1500);
  const tries = log.filter((l) => l.url.endsWith("chat.postMessage"));
  ok("ratelimited: the app waits Retry-After, retries once, and the DM lands", tries.length === 2 && tries[0].status === 429 && tries[1].response.ok === true && log.some((l) => l.url === "/hooks/resp" && /Sent/.test(l.body.text || "")), JSON.stringify(tries.map((t) => [t.status, t.response])));

  slackApi.setBotToken("a-different-token");
  o = await cmd("UEA2", CHA, "me", "circle-a");
  slackApi.setBotToken(env.SLACK_BOT_TOKEN);
  ok("invalid_auth: the command still answers, plainly", says(o, /didn't go through/) && o.log.some((l) => l.url.endsWith("conversations.open") && l.response?.error === "invalid_auth"));

  // The 3-second rule: acknowledge first, do the slow work after.
  slackApi.setLatency(2500);
  o = await cmd("UEA2", CHA, "me", "circle-a");
  ok("a slow Slack doesn't slow the command's acknowledgement", o.status === 200 && o.ack.ms < 1000 && o.ack.logAtAck === 0, JSON.stringify(o.ack));
  await sleep(9000);
  ok("the DM goes out after the acknowledgement", log.some((l) => l.url.endsWith("chat.postMessage") && /api\/magic\/verify/.test(l.body.text || "")));
  const slowClick = await press(uA, "fb_rate_3");
  ok("a slow Slack doesn't slow a button's acknowledgement", slowClick.status === 200 && slowClick.ms < 1000, String(slowClick.ms));
  await sleep(5000);
  slackApi.setLatency(0);
  ok(`every Slack-facing route acknowledged inside 3 seconds (slowest: ${slowest.what}, ${slowest.ms} ms)`, slowest.ms < 3000);
} catch (e) {
  console.error("\n" + (e instanceof Error ? e.message : e));
  failed++;
} finally {
  // Each step on its own, in dependency order, so one failure can't leave the rest behind.
  const tidy = (q) => { try { sql(q); } catch { /* nothing to tidy, or already gone */ } };
  const mine = "(SELECT id FROM circles WHERE slack_channel_id LIKE 'CTEST%')";
  tidy("DELETE FROM starter_votes WHERE starter_id NOT IN (SELECT id FROM conversation_starters WHERE source='seed') OR slack_user_id LIKE 'UF%' OR slack_user_id LIKE 'UR%' OR slack_user_id LIKE 'UE%'");
  tidy("DELETE FROM feedback WHERE text='Let me pick my day'");
  // Rate-limit counters live in local KV; clear this run's so repeated runs start the same.
  for (const u of ["UF1", "UF2", "UF3", "UF4", "UEA2", "UEX"]) for (const k of [`rl:wall:${u}`, `rl:feedback:${u}`, `rl:profile:${u}`]) { try { execSync(`npx wrangler kv key delete --local --binding KV "${k}"`, { cwd: root, stdio: "ignore" }); } catch { /* none set */ } }
  tidy("DELETE FROM profiles WHERE slack_user_id LIKE 'UE%' OR slack_user_id LIKE 'UF%'");
  tidy(`DELETE FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE circle_id IN ${mine})`);
  tidy(`DELETE FROM pairs WHERE circle_id IN ${mine}`);
  tidy(`DELETE FROM rounds WHERE circle_id IN ${mine}`);
  tidy(`DELETE FROM circle_wall WHERE circle_id IN ${mine}`);
  tidy(`DELETE FROM conversation_starters WHERE source='community' AND circle_id IN ${mine}`);
  tidy(`DELETE FROM participants WHERE circle_id IN ${mine}`);
  tidy(`DELETE FROM circles WHERE slack_channel_id LIKE 'CTEST%'`);
  tidy("UPDATE conversation_starters SET score = COALESCE((SELECT SUM(value) FROM starter_votes v WHERE v.starter_id = conversation_starters.id), 0)");
  mock.close();
  console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
  process.exit(failed ? 1 : 0);
}
