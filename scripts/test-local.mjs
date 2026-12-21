// End-to-end check of the Slack flows with no real Slack.
// Starts a fake Slack API, sends correctly signed /sip requests to your running dev server, and checks the results.
// Usage: run `npm run dev` (port from APP_BASE_URL) in one terminal, then `npm run test:local` in another.
import crypto from "node:crypto";
import http from "node:http";
import { execSync } from "node:child_process";
import { readDevVars, root } from "./lib.mjs";

const env = readDevVars();
const BASE = env.APP_BASE_URL?.replace(/\/+$/, "");
const MOCK = env.SLACK_API_URL?.replace(/\/+$/, "");
if (!BASE || !MOCK || !env.SLACK_SIGNING_SECRET) {
  console.error("Set APP_BASE_URL, SLACK_SIGNING_SECRET and SLACK_API_URL (e.g. http://localhost:4010) in .dev.vars.");
  process.exit(1);
}
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(MOCK)) {
  console.error("SLACK_API_URL must point at localhost for this test. Refusing to run against anything else.");
  process.exit(1);
}

// ---- fake Slack ----
const log = [];
let failGroup = false;
const mock = http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d));
  req.on("end", () => {
    const body = b ? JSON.parse(b) : {};
    log.push({ url: req.url, body });
    res.setHeader("content-type", "application/json");
    if (req.url.endsWith("conversations.open")) res.end(JSON.stringify(failGroup && String(body.users || "").includes(",") ? { ok: false, error: "missing_scope" } : { ok: true, channel: { id: "D999" } }));
    else if (req.url.endsWith("users.info")) res.end(JSON.stringify({ ok: true, user: { name: "mm", profile: { display_name: "Maya" } } }));
    else res.end(JSON.stringify({ ok: true }));
  });
});
await new Promise((r) => mock.listen(new URL(MOCK).port, r));

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rfetch = async (...a) => { for (let i = 0; i < 3; i++) { try { return await fetch(...a); } catch (e) { if (i === 2) throw e; } } };
const sign = (body, ts = Math.floor(Date.now() / 1000), sec = env.SLACK_SIGNING_SECRET) => ({
  "x-slack-request-timestamp": String(ts),
  "x-slack-signature": "v0=" + crypto.createHmac("sha256", sec).update(`v0:${ts}:${body}`).digest("hex"),
  "content-type": "application/x-www-form-urlencoded",
});
const CH = "CTEST" + crypto.randomBytes(3).toString("hex").toUpperCase();
const cmd = async (user, channel, text, name = "test-channel") => {
  log.length = 0;
  const body = new URLSearchParams({ user_id: user, user_name: "u", channel_id: channel, channel_name: name, text, response_url: MOCK + "/hooks/resp" }).toString();
  const r = await rfetch(BASE + "/api/slack/commands", { method: "POST", headers: sign(body), body });
  await sleep(1200); // the handler finishes after the ack
  return { status: r.status, log: [...log] };
};
const sql = (q) => JSON.parse(execSync(`npx wrangler d1 execute DB --local --json --command "${q}"`, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString())[0].results;

let failed = 0;
const ok = (label, cond, extra = "") => { console.log(cond ? "PASS" : "FAIL", label, cond ? "" : extra); if (!cond) failed++; };
const says = (o, re) => o.log.some((l) => re.test(l.body.text || ""));

try {
  await rfetch(BASE + "/link-expired").catch(() => { throw new Error(`Can't reach ${BASE}. Start the app first with: npm run dev`); });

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
  o = await cmd("U1", CH, "setup"); ok("second setup says already a Circle", says(o, /already/));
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
  o = await cmd("U2", CH, "wall"); ok("unfinished commands answer plainly", says(o, /isn't open yet/));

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
  ok("each group gets one shared group DM", log.filter((l) => l.url.endsWith("conversations.open") && String(l.body.users).includes(",")).length === 3 && posts.length === 3);
  ok("the DM has intros and starters", posts.every((t) => /I bake bread|Hasn't added/.test(t) && t.includes("A couple of things to get going") && /<@UR\d>/.test(t)));
  ok("typed text is escaped so it can't ping or link", posts.some((t) => t.includes("&lt;!channel&gt; &amp; co")) && !posts.some((t) => t.includes("<!channel>")));

  const r1 = res.roundId;
  j = await (await run({ circleId: RC }, RS)).json(); const r2 = j.results[0].roundId;
  j = await (await run({ circleId: RC }, RS)).json(); const r3 = j.results[0].roundId;
  const e1 = new Set(edges(pairsOf(r1).map((p) => [p.a, p.b]))), e2 = new Set(edges(pairsOf(r2).map((p) => [p.a, p.b]))), e3 = edges(pairsOf(r3).map((p) => [p.a, p.b]));
  ok("round 2 avoids round 1 partners", ![...e2].some((e) => e1.has(e)));
  ok("round 3 avoids partners from rounds 1 and 2", !e3.some((e) => e1.has(e) || e2.has(e)));
  const st = (rid) => new Set(sql(`SELECT starter_id FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE round_id='${rid}')`).map((x) => x.starter_id));
  ok("recently sent starters are skipped", ![...st(r2)].some((x) => st(r1).has(x)) && ![...st(r3)].some((x) => st(r1).has(x) || st(r2).has(x)));

  failGroup = true; log.length = 0;
  j = await (await run({ circleId: RC }, RS)).json();
  const fb = log.filter((l) => l.url.endsWith("chat.postMessage")).map((l) => l.body.text);
  ok("if group DMs fail, each person is DMed instead", j.results[0].status === "paired" && j.results[0].delivered === j.results[0].pairs && fb.length === j.results[0].people && fb.every((t) => /paired with/.test(t)), JSON.stringify(j.results[0]));
  failGroup = false;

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
  const act = async (user, action_id, value, sec) => {
    log.length = 0;
    const b = new URLSearchParams({ payload: JSON.stringify({ type: "block_actions", user: { id: user }, response_url: MOCK + "/hooks/resp", actions: [{ action_id, value }] }) }).toString();
    const r = await rfetch(BASE + "/api/slack/interactivity", { method: "POST", headers: sign(b, undefined, sec), body: b });
    await sleep(1000);
    return { status: r.status, hook: log.find((l) => l.url === "/hooks/resp")?.body };
  };
  let a = await act("UR2", "skip_next", idOf("UR2"));
  ok("Skip next round sets the skip and replaces the message", a.status === 200 && stat("UR2").o === 1 && a.hook?.replace_original === true && /sitting this round out/.test(a.hook.text), JSON.stringify(a));
  a = await act("UR2", "stay_in", idOf("UR2"));
  ok("Keep me in undoes the skip", stat("UR2").o === 0 && /in for the next round/.test(a.hook?.text ?? ""));
  a = await act("UR3", "pause_me", idOf("UR3"));
  ok("Pause me pauses", stat("UR3").s === "paused" && /break/.test(a.hook?.text ?? ""));
  a = await act("UR4", "pause_me", idOf("UR5"));
  ok("someone else's button changes nothing", stat("UR5").s === "active" && !a.hook);
  ok("a button with a bad signature is 401", (await act("UR2", "skip_next", idOf("UR2"), "wrong")).status === 401 && stat("UR2").o === 0);
  o = await cmd("UR5", CHR, "pause", "round-test"); ok("/sip pause pauses you", stat("UR5").s === "paused" && says(o, /break/));
  o = await cmd("UR5", CHR, "resume", "round-test"); ok("/sip resume brings you back", stat("UR5").s === "active" && says(o, /back in/));
  o = await cmd("U9", CHR, "pause", "round-test"); ok("/sip pause for a non-member says join first", says(o, /not in this Circle/));

  // /sip run, trio, and the guards
  await cmd("UT1", CHT, "setup", "trio-test"); await cmd("UT2", CHT, "join", "trio-test"); await cmd("UT3", CHT, "join", "trio-test");
  const TC = circleId(CHT);
  o = await cmd("UT2", CHT, "run", "trio-test"); ok("/sip run is for organizers only", says(o, /organizers/) && sql(`SELECT count(*) n FROM rounds WHERE circle_id='${TC}'`)[0].n === 0);
  await cmd("UT1", CHT, "join", "trio-test");
  o = await cmd("UT1", CHT, "run", "trio-test");
  ok("/sip run pairs three people as a trio and announces it", o.log.some((l) => l.body.response_type === "in_channel" && /3 people in 1 group/.test(l.body.text)));
  ok("the trio has a third member", sql(`SELECT member_c_id c FROM pairs WHERE circle_id='${TC}'`)[0].c !== null);
  sql(`UPDATE circles SET cadence='weekly' WHERE id='${TC}'`);
  if (sql("SELECT count(*) n FROM circles WHERE cadence='weekly'")[0].n === 1) {
    j = await (await run({ cadence: "weekly" }, RS)).json();
    ok("a cadence run skips a Circle that just ran", j.results.length === 1 && j.results[0].status === "ran_recently", JSON.stringify(j.results));
  } else console.log("SKIP cadence guard check (other weekly Circles exist locally)");
  sql(`UPDATE participants SET status='paused' WHERE circle_id='${TC}' AND slack_user_id IN ('UT2','UT3')`);
  o = await cmd("UT1", CHT, "run", "trio-test"); ok("a round with fewer than two people says so", says(o, /at least two/));
  sql(`UPDATE circles SET status='paused' WHERE id='${TC}'`);
  o = await cmd("UT1", CHT, "run", "trio-test"); ok("a paused Circle does not run", says(o, /paused/));
} catch (e) {
  console.error("\n" + (e instanceof Error ? e.message : e));
  failed++;
} finally {
  try {
    for (const c of [CH, CH + "R", CH + "T"]) {
      const cid = `(SELECT id FROM circles WHERE slack_channel_id='${c}')`;
      sql(`DELETE FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE circle_id IN ${cid})`);
      sql(`DELETE FROM pairs WHERE circle_id IN ${cid}`);
      sql(`DELETE FROM rounds WHERE circle_id IN ${cid}`);
      sql(`DELETE FROM participants WHERE circle_id IN ${cid}`);
      sql(`DELETE FROM circles WHERE slack_channel_id='${c}'`);
    }
  } catch { /* nothing to clean */ }
  mock.close();
  console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
  process.exit(failed ? 1 : 0);
}
