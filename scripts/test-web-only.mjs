// Web-only pilot checks. Run the app with NO Slack secrets (see README), then: npm run test:web-only
import { execSync } from "node:child_process";
import { readDevVars, root } from "./lib.mjs";

const env = readDevVars();
if (Object.keys(env).some((k) => k.startsWith("SLACK_"))) { console.error("This test is for web-only mode. Remove every SLACK_* line from .dev.vars and restart the app."); process.exit(1); }
const BASE = env.APP_BASE_URL?.replace(/\/+$/, "");
if (!BASE) { console.error("Set APP_BASE_URL in .dev.vars."); process.exit(1); }
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error(`Refusing to test ${BASE}. Local only.`); process.exit(1); }

const sql = (q) => JSON.parse(execSync(`npx wrangler d1 execute DB --local --json --command "${q}"`, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString())[0].results;
let failed = 0;
const ok = (label, cond, extra = "") => { console.log(cond ? "PASS" : "FAIL", label, cond ? "" : extra); if (!cond) failed++; };
// The dev server closes idle connections while a slow database call runs, so retry a reset once on a fresh connection.
const rfetch = async (url, init) => { try { return await fetch(url, init); } catch { return fetch(url, init); } };
const post = (path, body, cookie) => rfetch(BASE + path, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const get = (path, cookie) => rfetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
const ck = (r) => r.headers.get("set-cookie")?.split(";")[0] ?? null;

try {
  await get("/link-expired").then((r) => { if (r.status !== 200) throw new Error(`Can't reach ${BASE}. Start the app first (npm run dev -- -p 3200).`); });

  // Slack is parked: every Slack-facing route answers 404 and makes no call.
  for (const p of ["/api/slack/commands", "/api/slack/interactivity", "/api/slack/events", "/api/rounds/remind", "/api/rounds/feedback"]) {
    const r = await post(p, {}); const j = await r.json().catch(() => ({}));
    ok(`${p} is parked in web-only mode`, r.status === 404 && j.error === "slack_not_enabled", `${r.status}`);
  }
  ok("the landing page renders with no Slack secrets", (await get("/")).status === 200);
  ok("/start renders", (await get("/start")).status === 200);

  // Create a Circle.
  ok("create needs JSON", (await rfetch(BASE + "/api/circles/create", { method: "POST", body: "x" })).status === 415);
  ok("create needs a Circle name", (await post("/api/circles/create", { name: "  ", yourName: "Olive" })).status === 400);
  ok("create needs your name", (await post("/api/circles/create", { name: "WO test", yourName: "" })).status === 400);
  ok("create rejects an odd Slack handle", (await post("/api/circles/create", { name: "WO test", yourName: "Olive", handle: "no spaces!" })).status === 400);
  const made = await post("/api/circles/create", { name: "WO test", yourName: "Olive Organizer", handle: "@olive.o" });
  const org = ck(made), cid = (await made.json()).circleId;
  ok("a Circle is created and the creator is signed in", made.status === 201 && !!org && !!cid);
  const row = sql(`SELECT slack_channel_id c, organizer_slack_ids o FROM circles WHERE id='${cid}'`)[0];
  ok("the Circle is web-only and the organizer is a web identity with the handle", row.c === `web:${cid}` && /web:[0-9a-f-]{36}@olive\.o/.test(row.o));
  ok("the organizer is also the first person in it", sql(`SELECT count(*) n FROM participants WHERE circle_id='${cid}'`)[0].n === 1);
  const setup = await (await get(`/circle/${cid}`, org)).text();
  ok("the organizer sees the Circle page with the join link card and no cadence picker", setup.includes("Share this link") && !setup.includes("How often this Circle pairs"));

  // Join from the public link.
  const joinPage = await get(`/join/${cid}`);
  ok("the join page is public", joinPage.status === 200 && (await joinPage.text()).includes("WO test"));
  ok("an unknown join link says so", (await (await get("/join/00000000-0000-0000-0000-000000000000")).text()).includes("doesn&#x27;t lead anywhere"));
  ok("join needs a name", (await post("/api/join", { circleId: cid, name: "", intro: "hi" })).status === 400);
  ok("join rejects a long intro", (await post("/api/join", { circleId: cid, name: "X", intro: "x".repeat(501) })).status === 400);
  ok("join rejects an odd handle", (await post("/api/join", { circleId: cid, name: "X", handle: "bad handle" })).status === 400);
  ok("join to a missing Circle is 404", (await post("/api/join", { circleId: "nope", name: "X" })).status === 404);
  const people = [["Sam Ortiz", "Sourdough obsessive.", "sam.o"], ["Priya Nair", "Climbs things.", ""], ["Alex Rivera", "Bakes, badly.", "@alex"]];
  const jars = [];
  for (const [name, intro, handle] of people) {
    const r = await post("/api/join", { circleId: cid, name, intro, handle }); jars.push(ck(r));
    ok(`${name} joins and is signed in`, r.status === 201 && !!ck(r));
  }
  ok("each person is one participant row", sql(`SELECT count(*) n FROM participants WHERE circle_id='${cid}'`)[0].n === 4);
  ok("a Slack handle is kept for the organizer", sql(`SELECT count(*) n FROM participants WHERE circle_id='${cid}' AND slack_user_id LIKE '%@sam.o'`)[0].n === 1);
  const again = await post("/api/join", { circleId: cid, name: "Sam O.", intro: "Updated line." }, jars[0]);
  ok("joining twice from one browser updates, not duplicates", again.status === 201 && sql(`SELECT count(*) n FROM participants WHERE circle_id='${cid}'`)[0].n === 4 && sql(`SELECT intro i FROM participants WHERE display_name='Sam O.' AND circle_id='${cid}'`)[0]?.i === "Updated line.");
  const me = await (await get("/me", jars[1])).text();
  ok("/me by session shows their own Circle and intro", me.includes("WO test") && me.includes("Climbs things."));
  ok("/me without a session goes to the link-expired page", (await get("/me")).headers.get("location")?.includes("link-expired") || (await (await get("/me")).text()).includes("link-expired"));

  // Pause and skip by session. Priya pauses.
  const pid = sql(`SELECT id FROM participants WHERE circle_id='${cid}' AND display_name='Priya Nair'`)[0].id;
  ok("a person can pause themselves", (await post("/api/me", { participantId: pid, status: "paused" }, jars[1])).status === 200 && sql(`SELECT status s FROM participants WHERE id='${pid}'`)[0].s === "paused");
  ok("a person can't pause someone else", (await post("/api/me", { participantId: pid, status: "active" }, jars[2])).status === 403);

  // Run a round: pairs are written, nothing is sent.
  ok("a non-organizer can't run a round", (await post("/api/circles/update", { circleId: cid, runRound: true }, jars[0])).status === 403);
  ok("no session can't run a round", (await post("/api/circles/update", { circleId: cid, runRound: true })).status === 401);
  const run = await post("/api/circles/update", { circleId: cid, runRound: true }, org); const rj = await run.json();
  ok("the organizer's round pairs the three active people", run.status === 200 && rj.round?.status === "paired" && rj.round.people === 3, JSON.stringify(rj));
  ok("the round is manual: nothing delivered, nothing failed", rj.round?.manual === true && rj.round.delivered === 0 && rj.round.failed === 0);
  ok("a pair row and two starters were written", sql(`SELECT count(*) n FROM pairs WHERE circle_id='${cid}'`)[0].n >= 1 && sql(`SELECT count(*) n FROM pair_starters ps JOIN pairs p ON p.id=ps.pair_id WHERE p.circle_id='${cid}'`)[0].n === 2);

  // Round announcements.
  const ann = await (await get(`/circle/${cid}/round`, org)).text();
  ok("the announcements view shows a hello for each paired person", ["Olive Organizer", "Sam O.", "Alex Rivera"].every((n) => ann.includes(n)));
  ok("the paused person is not in the round", !ann.includes("To Priya"));
  ok("each hello has both intros, and the copy buttons are there", ann.includes("Updated line.") && ann.includes("Bakes, badly.") && ann.includes("Copy all"));
  // The page carries each hello twice (the card and the copy-button data), so these are minimums.
  ok("each hello carries two starters", (ann.match(/A couple of things to get you going:/g) || []).length >= 3 && (ann.match(/•/g) || []).length >= 3 * 4);
  ok("a person's Slack handle shows beside their name", ann.includes("@sam.o") && ann.includes("@alex"));
  ok("a non-organizer can't read the announcements", (await (await get(`/circle/${cid}/round`, jars[0])).text()).includes("for the Circle"));
  { const r = await get(`/circle/${cid}/round`); ok("no session is sent to link-expired", /link-expired/.test(r.headers.get("location") ?? "") || (await r.text()).includes("link-expired")); }
} catch (e) {
  console.error("\n" + (e instanceof Error ? e.message : e), e?.cause ? `(${e.cause.code ?? e.cause.message})` : ""); failed++;
} finally {
  const run = (q) => { try { sql(q); } catch { /* already gone */ } };
  const mine = "(SELECT id FROM circles WHERE slack_channel_id LIKE 'web:%')";
  run(`DELETE FROM pair_starters WHERE pair_id IN (SELECT id FROM pairs WHERE circle_id IN ${mine})`);
  run(`DELETE FROM pairs WHERE circle_id IN ${mine}`); run(`DELETE FROM rounds WHERE circle_id IN ${mine}`);
  try { for (const k of JSON.parse(execSync("npx wrangler kv key list --local --binding KV --prefix rl:web-", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString())) execSync(`npx wrangler kv key delete --local --binding KV "${k.name}"`, { cwd: root, stdio: "ignore" }); } catch { /* none */ }
  run(`DELETE FROM participants WHERE circle_id IN ${mine}`); run("DELETE FROM circles WHERE slack_channel_id LIKE 'web:%'");
}
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
