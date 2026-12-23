// Guided tour of a full Sip & Connect lifecycle against the mock Slack.
// Usage: npm run slack:tour            (walks the lifecycle, then keeps the mock up so you can click around)
//        npm run slack:tour -- --no-hold   (walks it and exits)
// Needs the app running (npm run dev -- -p 3100). Starts the mock itself if it is not running.
// It clears your LOCAL Circles and people first (the seed starters stay). Same as "Reset local data" in the mock.
import { spawn, execSync } from "node:child_process";
import nodePath from "node:path";
import { fileURLToPath } from "node:url";
import { readDevVars } from "./lib.mjs";

const root = nodePath.join(nodePath.dirname(fileURLToPath(import.meta.url)), "..");
const env = readDevVars();
const APP = env.APP_BASE_URL?.replace(/\/+$/, "");
const MOCK = env.SLACK_API_URL?.replace(/\/+$/, "");
const hold = !process.argv.includes("--no-hold");
if (!APP || !MOCK || !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(MOCK)) {
  console.error("Set APP_BASE_URL and SLACK_API_URL (http://localhost:4010) in .dev.vars first. The tour only talks to a local mock.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body = {}) => (await fetch(MOCK + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const get = async (path) => (await fetch(MOCK + path)).json();
const sql = (q) => JSON.parse(execSync(`npx wrangler d1 execute DB --local --json --command "${q.replace(/"/g, '\\"')}"`, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString())[0].results;

let step = 0;
const head = (t) => console.log(`\n\x1b[1m${++step}. ${t}\x1b[0m`);
const say = (t) => console.log("   " + t);
const mask = (t) => String(t ?? "").replace(/token=[^\s|>]+/g, "token=…");

// ---- make sure the app and the mock are up ----
try { await fetch(APP + "/link-expired"); } catch { console.error(`The app isn't answering at ${APP}. Start it first: npm run dev -- -p ${new URL(APP).port || 3100}`); process.exit(1); }
let child = null;
let up = await get("/_state").then(() => true, () => false);
if (!up) {
  child = spawn("node", ["scripts/slack-mock.mjs"], { cwd: root, stdio: "ignore", detached: false });
  for (let i = 0; i < 30 && !up; i++) { await sleep(300); up = await get("/_state").then(() => true, () => false); }
  if (!up) { console.error("The mock didn't start. Run npm run slack:mock to see why."); child.kill(); process.exit(1); }
  console.log("Started the mock Slack for this tour.");
} else console.log("Using the mock Slack that is already running.");
const stop = () => { if (child) child.kill(); };
process.on("SIGINT", () => { stop(); process.exit(0); });

// ---- helpers over the inbox ----
const people = { UMAYA: "Maya", USAM: "Sam", UPRIYA: "Priya", UALEX: "Alex" };
const CH = "CSIPTEST1";
let seen = 0;
const nameOf = (id) => people[id] || id;
async function newCalls() {
  const { calls } = await get("/_inbox.json");
  const fresh = calls.slice(seen);
  seen = calls.length;
  return fresh;
}
function describe(c) {
  if (c.kind === "response_url") return `   ${c.request?.response_type === "in_channel" ? "reply in channel" : "reply only you see"}${c.request?.replace_original ? " (replaces the message)" : ""}: ${mask(c.request?.text)}`;
  if (c.what === "conversations.open" || c.what === "users.info") return null;
  if (c.what !== "chat.postMessage") return `   Slack call ${c.what}: ${c.response?.ok ? "ok" : c.response?.error}`;
  const b = c.request || {};
  const where = String(b.channel).startsWith("D") ? `DM to ${nameOf(String(b.channel).slice(1))}` : `post in #${b.channel}`;
  const out = [`   ${where}: ${mask(b.text)}`];
  for (const blk of b.blocks || []) {
    if (blk.type === "actions") out.push("      buttons: " + blk.elements.map((e) => `[${e.text.text}]`).join(" "));
    else if (blk.type === "section" && blk.text?.text && blk.text.text !== b.text) out.push("      " + mask(blk.text.text).replace(/\n/g, "\n      "));
    else if (blk.type === "context") out.push("      (" + mask(blk.elements.map((e) => e.text).join(" ")) + ")");
  }
  return out.join("\n");
}
async function show(wait = 600) {
  await sleep(wait);
  const fresh = await newCalls();
  const lines = fresh.map(describe).filter(Boolean);
  if (!lines.length) say("(nothing sent to Slack)");
  for (const l of lines) console.log(l);
  return fresh;
}
async function cmd(user, text) {
  const r = await post("/_cmd", { user, channel: CH, text: `/sip ${text}` });
  say(`${nameOf(user)} types /sip ${text}  -> acked ${r.status} in ${r.ms} ms`);
  return r;
}
async function press(user, action_id, label) {
  const r = await post("/_press", { user, action_id });
  say(`${nameOf(user)} clicks [${label}]  -> ${r.ok === false ? r.error : "sent through /api/slack/interactivity"}`);
  return r;
}
const linkOf = (calls, userId) => {
  const c = [...calls].reverse().find((x) => x.what === "chat.postMessage" && x.request?.channel === "D" + userId && /api\/magic\/verify/.test(x.request.text || ""));
  return c ? (c.request.text.match(/https?:\/\/[^\s|>]+\/api\/magic\/verify\?token=[^\s|>]+/) || [])[0] : null;
};
async function login(link) {
  const r = await fetch(link, { redirect: "manual" });
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).find((c) => c.startsWith("sc_session="));
  return { status: r.status, where: r.headers.get("location"), cookie };
}

// ================= the tour =================
head("Start clean");
await post("/_reset-data");
await post("/_clear-rules");
await post("/_bot", { channel: CH, in: true });
say("Local Circles and people cleared. Seed starters kept. Mock inbox emptied.");
seen = 0;

head("Maya runs /sip setup in #sip-test");
await cmd("UMAYA", "setup");
let out = await show();
if (out.some((c) => /isn.t switched on/.test(mask(c.request?.text)))) { say("ALLOWED_CHANNEL_IDS in .dev.vars blocks this channel. Remove it for the tour."); stop(); process.exit(1); }

head("Maya, Sam, Priya and Alex join and write an intro");
const intros = {
  UMAYA: "Product designer, sourdough baker, always up for a walk-and-talk.",
  USAM: "Data engineer who collects mechanical keyboards and trail maps.",
  UPRIYA: "Support lead, runs a tiny book club, loves a good pun.",
  UALEX: "Front-end dev, learning the cello badly and cheerfully.",
};
const cookies = {};
for (const u of Object.keys(people)) {
  await cmd(u, "join");
  const calls = await show();
  const link = linkOf(calls, u);
  if (!link) { say("No magic link arrived. Stopping."); stop(); process.exit(1); }
  const l = await login(link);
  cookies[u] = l.cookie;
  say(`${nameOf(u)} opens the link -> ${l.status} to ${l.where} (signed in: ${!!l.cookie})`);
  const pid = sql(`SELECT id FROM participants WHERE slack_user_id='${u}'`)[0]?.id;
  const r = await fetch(APP + "/api/me", { method: "POST", headers: { "content-type": "application/json", cookie: l.cookie }, body: JSON.stringify({ participantId: pid, intro: intros[u] }) });
  say(`${nameOf(u)} saves an intro on /me -> ${r.status}`);
}

head("Maya runs a round from her Circle's setup page");
const circleId = sql(`SELECT id FROM circles WHERE slack_channel_id='${CH}'`)[0].id;
await cmd("UMAYA", "setup");
const setupCalls = await show();
const orgLink = (setupCalls.map((c) => c.request?.text || "").join("\n").match(/https?:\/\/[^\s|>]+\/api\/magic\/verify\?token=[^\s|>]+/) || [])[0];
if (!orgLink) { say("No setup link arrived. Stopping."); stop(); process.exit(1); }
const org = await login(orgLink);
say(`Maya opens her setup link -> ${org.status} to ${org.where}`);
const run = await fetch(APP + "/api/circles/update", { method: "POST", headers: { "content-type": "application/json", cookie: org.cookie }, body: JSON.stringify({ circleId, runRound: true }) });
say(`Maya presses "Run a round" on the setup page -> ${run.status}`);
await show(1500);
say("Each person got their own DM (no group chats). Match DMs carry no buttons by design: nobody can reject a match.");

head("Reminders go out (what the scheduled Slack Workflow does)");
await post("/_scheduler", { kind: "remind", channel: CH });
await show(1500);

head("Sam clicks Skip next round, Priya clicks Pause me");
await press("USAM", "skip_next", "Skip next round");
await press("UPRIYA", "pause_me", "Pause me");
await show();
const row = (u) => sql(`SELECT status, opt_out_next_round o FROM participants WHERE slack_user_id='${u}'`)[0];
say(`In the database now: Sam sitting out = ${row("USAM").o}, Priya status = ${row("UPRIYA").status}`);
{
  const pid = sql(`SELECT id FROM participants WHERE slack_user_id='UPRIYA'`)[0].id;
  const r = await fetch(APP + "/api/me", { method: "POST", headers: { "content-type": "application/json", cookie: cookies.UPRIYA }, body: JSON.stringify({ participantId: pid, status: "active" }) });
  say(`Priya hops back in from her page -> ${r.status}`);
}

head("Feedback goes out after the round (the third workflow)");
await post("/_scheduler", { kind: "feedback", channel: CH });
await show(1500);

head("Maya answers: connected, 4 out of 5, and [Good one] on a starter");
await press("UMAYA", "fb_connected", "We connected");
await press("UMAYA", "fb_rate_4", "4");
await press("UMAYA", "vote_up", "Good one");
await show();
const pr = sql("SELECT status, value_rating r FROM pairs WHERE value_rating IS NOT NULL OR status='connected'");
const votes = sql("SELECT count(*) n FROM starter_votes")[0].n;
say(`In the database now: ${pr.length ? pr.map((p) => `pair ${p.status}${p.r ? `, rating ${p.r}` : ""}`).join("; ") : "no pair answered"}; starter votes: ${votes}`);

head("Maya opens her pages: /me (history is on it), her Circle setup, and her Circles list");
for (const p of ["/me", `/circle/${circleId}`, "/dashboard"]) {
  const r = await fetch(APP + p, { headers: { cookie: cookies.UMAYA }, redirect: "manual" });
  const html = await r.text();
  const title = (html.match(/<h1[^>]*>(.*?)<\/h1>/s) || [])[1]?.replace(/<[^>]+>/g, "") ?? "";
  say(`${p} -> ${r.status}${title ? `, heading: "${title.trim()}"` : ""}`);
}

head("Done");
const slow = (await get("/_inbox.json")).calls.length;
say(`${slow} calls went to the mock Slack. Open them one by one in the inbox.`);
console.log(`\n   Click around:  ${MOCK}\n   Exact messages: ${MOCK}/inbox\n   JSON log:       .slack-mock/calls.jsonl  (holds DM text, so keep it local)`);
if (!hold || !child) { stop(); process.exit(0); }
console.log("\nThe mock stays up so you can click through the same session. Press Ctrl-C to stop it.");
await new Promise(() => {});
