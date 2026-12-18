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
const mock = http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d));
  req.on("end", () => {
    const body = b ? JSON.parse(b) : {};
    log.push({ url: req.url, body });
    res.setHeader("content-type", "application/json");
    if (req.url.endsWith("conversations.open")) res.end(JSON.stringify({ ok: true, channel: { id: "D999" } }));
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
} catch (e) {
  console.error("\n" + (e instanceof Error ? e.message : e));
  failed++;
} finally {
  try {
    sql(`DELETE FROM participants WHERE circle_id IN (SELECT id FROM circles WHERE slack_channel_id='${CH}')`);
    sql(`DELETE FROM circles WHERE slack_channel_id='${CH}'`);
  } catch { /* nothing to clean */ }
  mock.close();
  console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
  process.exit(failed ? 1 : 0);
}
