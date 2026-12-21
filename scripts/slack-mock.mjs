// Interactive mock Slack for local development. No Slack account, app or install needed.
// It plays the workspace: you pick a person and a channel, type /sip commands, and see replies and DMs.
// It sends correctly signed requests to your running app, and answers the app's Slack API calls.
// Usage: `npm run dev -- -p 3100` in one terminal, `npm run slack:mock` in another, then open the URL it prints.
// Needs SLACK_API_URL=http://localhost:4010 in .dev.vars (restart the dev server after changing it).
import crypto from "node:crypto";
import http from "node:http";
import { execSync } from "node:child_process";
import { readDevVars, root } from "./lib.mjs";

const env = readDevVars();
const APP = (env.APP_BASE_URL || "http://localhost:3100").replace(/\/+$/, "");
const MOCK = (env.SLACK_API_URL || "").replace(/\/+$/, "");
if (!env.SLACK_SIGNING_SECRET) { console.error("SLACK_SIGNING_SECRET is missing in .dev.vars."); process.exit(1); }
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(MOCK)) {
  console.error("Set SLACK_API_URL=http://localhost:4010 in .dev.vars (a localhost URL), restart the dev server, then run this again.");
  process.exit(1);
}
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP)) { console.error(`Refusing to send requests to ${APP}. Local only.`); process.exit(1); }
const PORT = Number(new URL(MOCK).port);

// ---- the pretend workspace ----
const users = [
  { id: "UMAYA", name: "Maya Chen" }, { id: "USAM", name: "Sam Ortiz" }, { id: "UPRIYA", name: "Priya Nair" },
  { id: "UALEX", name: "Alex Rivera" }, { id: "UJO", name: "Jo Park" }, { id: "UDEV", name: "Dev Patel" },
];
const channels = [
  { id: "CDESIGN01", name: "design-crit" }, { id: "CSIPTEST1", name: "sip-test" }, { id: "CBOOKCLUB", name: "book-club" },
];
let messages = [];
let seq = 0;
let rev = 0; // bumps on any change so the page knows to redraw
const pending = new Map(); // command id -> { user, channel }
const add = (m) => { rev++; messages.push({ id: ++seq, ts: Date.now(), ...m }); };
const dmChannel = (userId) => "D" + userId;

function sign(body) {
  const ts = Math.floor(Date.now() / 1000);
  return {
    "x-slack-request-timestamp": String(ts),
    "x-slack-signature": "v0=" + crypto.createHmac("sha256", env.SLACK_SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex"),
    "content-type": "application/x-www-form-urlencoded",
  };
}

async function runCommand({ user, channel, text }) {
  const u = users.find((x) => x.id === user);
  const c = channels.find((x) => x.id === channel);
  const shown = String(text || "").trim();
  add({ channel, to: user, kind: "cmd", from: user, text: shown });
  const m = shown.match(/^\/sip(?:\s+(.*))?$/i);
  if (!m) return add({ channel, to: user, kind: "bot", text: "Only /sip is a command in this mock. Try /sip join" });
  const id = crypto.randomBytes(4).toString("hex");
  pending.set(id, { user, channel });
  const body = new URLSearchParams({
    command: "/sip", text: m[1] ?? "", user_id: user, user_name: (u?.name || "friend").split(" ")[0].toLowerCase(),
    channel_id: channel, channel_name: c ? c.name : "directmessage", response_url: `${MOCK}/hooks/resp/${id}`, trigger_id: "mock." + id,
  }).toString();
  try {
    const r = await fetch(APP + "/api/slack/commands", { method: "POST", headers: sign(body), body });
    if (r.status !== 200) add({ channel, to: user, kind: "bot", text: `/sip failed with dispatch_failed (the app answered ${r.status}).` });
  } catch {
    add({ channel, to: user, kind: "bot", text: `/sip failed with dispatch_failed. Is the app running at ${APP}? Start it with: npm run dev -- -p ${new URL(APP).port || 3100}` });
  }
}

function resetData() {
  const stmts = [
    "DELETE FROM pair_starters", "DELETE FROM starter_votes", "DELETE FROM pairs", "DELETE FROM rounds",
    "DELETE FROM circle_wall", "DELETE FROM feedback", "DELETE FROM participants", "DELETE FROM circles",
    "DELETE FROM conversation_starters WHERE source='community'",
  ];
  for (const s of stmts) execSync(`npx wrangler d1 execute DB --local --command "${s}"`, { cwd: root, stdio: "ignore" });
}

// ---- server ----
const readJson = (req) => new Promise((resolve) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } }); });
const send = (res, obj, status = 200) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  try {
    if (req.method === "GET" && path === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(PAGE); }
    if (req.method === "GET" && path === "/_state") return send(res, { users, channels, messages, rev });
    const body = await readJson(req);

    // what the app calls (the Slack Web API)
    if (path.endsWith("/conversations.open")) {
      const ids = String(body.users || "").split(",").filter(Boolean);
      if (ids.length > 1) {
        return send(res, { ok: true, channel: { id: "M" + ids.sort().join("-") } });
      }
      return send(res, { ok: true, channel: { id: dmChannel(ids[0]) } });
    }
    if (path.endsWith("/chat.postMessage")) {
      const ch = String(body.channel || "");
      if (ch.startsWith("D")) add({ channel: ch, to: ch.slice(1), kind: "bot", text: body.text || "", blocks: body.blocks });
      else if (ch.startsWith("M")) add({ channel: ch, members: ch.slice(1).split("-"), kind: "bot", text: body.text || "" });
      else add({ channel: ch, kind: "bot", text: body.text || "" });
      return send(res, { ok: true });
    }
    if (path.endsWith("/users.info")) {
      const u = users.find((x) => x.id === body.user);
      return u ? send(res, { ok: true, user: { name: u.name.split(" ")[0].toLowerCase(), real_name: u.name, profile: { display_name: u.name, real_name: u.name } } }) : send(res, { ok: false, error: "user_not_found" });
    }
    if (path.startsWith("/hooks/resp/")) {
      const p = pending.get(path.split("/").pop());
      if (p && body.replace_original) { const m = messages.find((x) => x.id === p.msgId); if (m) { m.text = body.text; if (body.blocks) m.blocks = body.blocks; else delete m.blocks; rev++; } }
      else if (p) add(body.response_type === "in_channel" ? { channel: p.channel, kind: "bot", text: body.text } : { channel: p.channel, to: p.user, kind: "bot", text: body.text });
      return send(res, { ok: true });
    }

    // what the page calls
    if (path === "/_cmd") { runCommand(body); return send(res, { ok: true }); }
    if (path === "/_action") {
      const m = messages.find((x) => x.id === body.id);
      if (!m) return send(res, { ok: false }, 404);
      const id = crypto.randomBytes(4).toString("hex");
      pending.set(id, { user: body.user, channel: m.channel, msgId: m.id });
      const form = new URLSearchParams({ payload: JSON.stringify({ type: "block_actions", user: { id: body.user }, response_url: `${MOCK}/hooks/resp/${id}`, actions: [{ action_id: body.action_id, value: body.value }] }) }).toString();
      try { await fetch(APP + "/api/slack/interactivity", { method: "POST", headers: sign(form), body: form }); } catch { /* shown as a no-op */ }
      return send(res, { ok: true });
    }
    if (path === "/_scheduler") {
      // Stands in for a scheduled Slack Workflow: calls the app's run/remind route with the shared secret.
      const ch = channels.find((x) => x.id === body.channel);
      if (!ch || !["remind", "run", "feedback"].includes(body.kind)) return send(res, { ok: false }, 400);
      try {
        const out = JSON.parse(execSync(`npx wrangler d1 execute DB --local --json --command "SELECT id FROM circles WHERE slack_channel_id='${ch.id}'"`, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString());
        const circleId = out[0]?.results?.[0]?.id;
        if (!circleId) { add({ channel: ch.id, kind: "sys", text: `Scheduler: #${ch.name} is not a Circle yet. Run /sip setup first.` }); return send(res, { ok: true }); }
        const r = await fetch(`${APP}/api/rounds/${body.kind}`, { method: "POST", headers: { "content-type": "application/json", "x-run-secret": env.RUN_SECRET || "" }, body: JSON.stringify({ circleId }) });
        const j = await r.json().catch(() => ({}));
        const x = j.results?.[0];
        add({ channel: ch.id, kind: "sys", text: r.status !== 200 ? `Scheduler: the app answered ${r.status}.` : body.kind === "remind" ? `Scheduler: reminders sent to ${x?.sent ?? 0} people (status: ${x?.status}).` : body.kind === "feedback" ? `Scheduler: feedback asked of ${x?.sent ?? 0} people in ${x?.pairs ?? 0} groups (status: ${x?.status}).` : `Scheduler: round ${x?.status}${x?.pairs ? `, ${x.pairs} groups, ${x.people} people` : ""}.` });
      } catch (e) { add({ channel: ch.id, kind: "sys", text: "Scheduler: couldn't reach the app." }); }
      return send(res, { ok: true });
    }
    if (path === "/_user") {
      const name = String(body.name || "").trim().slice(0, 40);
      if (!name) return send(res, { ok: false }, 400);
      const id = "U" + name.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8) + crypto.randomBytes(1).toString("hex").toUpperCase();
      users.push({ id, name });
      return send(res, { ok: true, id });
    }
    if (path === "/_reset-chat") { messages = []; return send(res, { ok: true }); }
    if (path === "/_reset-data") { resetData(); messages = []; return send(res, { ok: true }); }
    send(res, { ok: false, error: "unknown_method" }, 404);
  } catch (e) {
    send(res, { ok: false, error: String(e.message || e) }, 500);
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`Mock Slack is up: http://localhost:${PORT}\nThe app at ${APP} must have SLACK_API_URL=${MOCK} (restart it after changing .dev.vars).`));

// ---- the page ----
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mock Slack (local)</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,sans-serif;background:#f7eedd;color:#2e2620;height:100vh;display:flex;flex-direction:column}
.banner{background:#2e2620;color:#fffbf2;padding:8px 16px;font-size:13px;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.banner button{font:inherit;font-size:12px;background:#fffbf2;border:0;border-radius:999px;padding:4px 12px;cursor:pointer}
.app{flex:1;display:flex;min-height:0}
.side{width:230px;background:#e9dcc3;padding:14px;overflow:auto;border-right:2.5px solid #2e2620}
.side h4{margin:14px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;opacity:.7}
.side select,.side input{width:100%;font:inherit;padding:6px;border:2px solid #2e2620;border-radius:8px;background:#fffbf2}
.item{display:block;width:100%;text-align:left;font:inherit;background:none;border:0;padding:5px 8px;border-radius:8px;cursor:pointer}
.item.on{background:#2e7d6b;color:#fffbf2}
.main{flex:1;display:flex;flex-direction:column;min-width:0}
.head{padding:12px 18px;border-bottom:2.5px solid #2e2620;font-weight:700;background:#fffbf2}
.msgs{flex:1;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.m{display:flex;gap:10px}.av{flex:none;width:36px;height:36px;border-radius:10px;border:2px solid #2e2620;display:grid;place-items:center;font-weight:700;font-size:13px;background:#a9d6be}
.av.bot{background:#e07a52}.name{font-weight:700}.only{font-size:12px;opacity:.65;margin-left:8px}
.cmd .txt{font-family:ui-monospace,monospace;opacity:.8}.txt{white-space:pre-wrap;word-break:break-word}.txt a{color:#2e7d6b;font-weight:700}
.empty{opacity:.6;margin:auto}
form{display:flex;gap:8px;padding:12px 18px;border-top:2.5px solid #2e2620;background:#fffbf2}
form input{flex:1;font:inherit;padding:10px 14px;border:2.5px solid #2e2620;border-radius:999px;background:#fffbf2}
form button,.chip{font:inherit;font-weight:700;border:2.5px solid #2e2620;border-radius:999px;background:#e07a52;padding:8px 18px;cursor:pointer}
.sys .txt{font-style:italic;opacity:.7}.ctx{font-size:13px;opacity:.7;margin-top:4px}.act{margin-top:6px;display:flex;gap:8px;flex-wrap:wrap}.act button{font:inherit;font-weight:700;font-size:14px;border:2px solid #2e2620;border-radius:8px;background:#fffbf2;padding:5px 12px;cursor:pointer}
.chips{display:flex;gap:6px;padding:0 18px 12px;background:#fffbf2;flex-wrap:wrap}.chip{background:#fffbf2;padding:4px 12px;font-size:13px}
</style></head><body>
<div class="banner"><span><b>Mock Slack</b>. Local only. Nothing here reaches real Slack.</span><span><button id="rc">Clear chat</button> <button id="rd">Reset local data</button></span></div>
<div class="app"><div class="side">
<h4>You are</h4><select id="user"></select>
<h4>Add a person</h4><input id="newuser" placeholder="Name, then Enter">
<h4>Channels</h4><div id="chans"></div>
<h4>Direct messages</h4><div id="dm"></div></div>
<div class="main"><div class="head" id="head"></div><div class="msgs" id="msgs"></div>
<div class="chips" id="chips"></div>
<form id="f"><input id="txt" autocomplete="off" placeholder="Type a command, like /sip join"><button>Send</button></form></div></div>
<script>
var S={users:[],channels:[],messages:[],rev:0},user=null,chan=null,sig="";
function $(i){return document.getElementById(i)}
function post(p,b){return fetch(p,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b||{})}).then(function(r){return r.json()})}
function uname(id){var u=S.users.filter(function(x){return x.id===id})[0];return u?u.name:id}
function initials(n){return n.split(" ").slice(0,2).map(function(p){return p[0]}).join("").toUpperCase()}
function isDmChan(c){return c&&(c[0]==="D"||c[0]==="M")}
function seen(m){return m.members?m.members.indexOf(user)>=0:(!m.to||m.to===user)}
function dec(t){return t.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&")}
function fill(el,text){
  var re=/<([^>|]+)(?:\\|([^>]*))?>|\\*([^*\\n]+)\\*|(?:^|\\s)_([^_\\n]+)_(?=\\s|$)/g,last=0,m;
  while((m=re.exec(text))){
    if(m.index>last)el.appendChild(document.createTextNode(dec(text.slice(last,m.index))));
    if(m[3]){var b=document.createElement("b");b.textContent=m[3];el.appendChild(b)}
    else if(m[4]){var it=document.createElement("i");it.textContent=m[4];el.appendChild(it)}
    else if(m[1][0]==="@"){el.appendChild(document.createTextNode("@"+uname(m[1].slice(1))))}
    else if(/^https?:\\/\\/(localhost|127\\.0\\.0\\.1)/.test(m[1])){var a=document.createElement("a");a.href=m[1];a.target="_blank";a.rel="noopener";a.textContent=m[2]||m[1];el.appendChild(a)}
    else el.appendChild(document.createTextNode(m[2]||m[1]));
    last=re.lastIndex;
  }
  if(last<text.length)el.appendChild(document.createTextNode(dec(text.slice(last))));
}
function render(){
  var us=$("user");us.innerHTML="";
  S.users.forEach(function(u){var o=document.createElement("option");o.value=u.id;o.textContent=u.name;if(u.id===user)o.selected=true;us.appendChild(o)});
  var cs=$("chans");cs.innerHTML="";
  S.channels.forEach(function(c){var b=document.createElement("button");b.className="item"+(chan===c.id?" on":"");b.textContent="# "+c.name;b.onclick=function(){chan=c.id;render()};cs.appendChild(b)});
  var d=$("dm");d.innerHTML="";var db=document.createElement("button");db.className="item"+(chan==="D"+user?" on":"");db.textContent="Sip n' Connect";db.onclick=function(){chan="D"+user;render()};d.appendChild(db);
  var groups={};S.messages.forEach(function(m){if(m.members&&m.members.indexOf(user)>=0)groups[m.channel]=m.members});
  Object.keys(groups).forEach(function(gc){var names=groups[gc].filter(function(i){return i!==user}).map(function(i){return uname(i).split(" ")[0]}).join(", ");var g=document.createElement("button");g.className="item"+(chan===gc?" on":"");g.textContent="You, "+names;g.onclick=function(){chan=gc;render()};d.appendChild(g)});
  var isDm=isDmChan(chan),c=S.channels.filter(function(x){return x.id===chan})[0];
  $("head").textContent=chan&&chan[0]==="M"?"Group message with "+(groups[chan]||[]).filter(function(i){return i!==user}).map(uname).join(", "):isDm?"Sip n' Connect (direct message)":"# "+(c?c.name:"");

  var box=$("msgs"),vis=S.messages.filter(function(m){return m.channel===chan&&seen(m)});
  var key=user+"|"+chan+"|"+vis.length+"|"+(vis.length?vis[vis.length-1].id:0)+"|"+S.rev;
  if(key===sig)return;sig=key;box.innerHTML="";
  if(!vis.length){var e=document.createElement("div");e.className="empty";e.textContent=isDm?"Nothing here yet. Magic links and match messages land here.":"Quiet in here. Try /sip setup, then /sip join.";box.appendChild(e)}
  vis.forEach(function(m){
    var row=document.createElement("div");row.className="m"+(m.kind==="cmd"?" cmd":"")+(m.kind==="sys"?" sys":"");
    var av=document.createElement("div");av.className="av"+(m.kind==="bot"?" bot":"");av.textContent=m.kind==="bot"?"SC":m.kind==="sys"?"~":initials(uname(m.from));
    var body=document.createElement("div"),nm=document.createElement("div");nm.className="name";nm.textContent=m.kind==="bot"?"Sip n' Connect":m.kind==="sys"?"Scheduler (stands in for a Slack Workflow)":uname(m.from);
    if(m.to&&!m.members&&!isDm){var o=document.createElement("span");o.className="only";o.textContent="Only visible to you";nm.appendChild(o)}
    var tx=document.createElement("div");tx.className="txt";fill(tx,m.text||"");body.appendChild(nm);body.appendChild(tx);
    if(m.blocks){m.blocks.forEach(function(b){if(b.type==="section"||b.type==="context"){var t=b.type==="section"?b.text.text:b.elements.map(function(e){return e.text}).join(" ");if(m.blocks.indexOf(b)===0&&t===m.text)return;var d=document.createElement("div");d.className=b.type==="context"?"txt ctx":"txt";fill(d,t);body.appendChild(d)}else if(b.type==="actions"){var ar=document.createElement("div");ar.className="act";b.elements.forEach(function(el){var bt=document.createElement("button");bt.textContent=el.text.text;bt.onclick=function(){post("/_action",{id:m.id,user:user,action_id:el.action_id,value:el.value})};ar.appendChild(bt)});body.appendChild(ar)}})}row.appendChild(av);row.appendChild(body);box.appendChild(row);
  });
  box.scrollTop=box.scrollHeight;
  var ch=$("chips");ch.innerHTML="";["/sip setup","/sip join","/sip me","/sip pause","/sip resume","/sip run","/sip history","/sip feedback","/sip wall"].forEach(function(t){var b=document.createElement("button");b.type="button";b.className="chip";b.textContent=t;b.onclick=function(){send(t)};ch.appendChild(b)});
  if(!isDmChan(chan)){[["Scheduler: send reminders","remind"],["Scheduler: pair now","run"],["Scheduler: ask for feedback","feedback"]].forEach(function(x){var b=document.createElement("button");b.type="button";b.className="chip";b.textContent=x[0];b.onclick=function(){post("/_scheduler",{kind:x[1],channel:chan})};ch.appendChild(b)})}
}
function send(t){if(isDmView()){S.messages.push({id:1e12,channel:chan,to:user,kind:"bot",text:"Slash commands work in channels. Pick a channel first.",ts:0});sig="";render();return}post("/_cmd",{user:user,channel:chan,text:t})}
function isDmView(){return isDmChan(chan)}
function poll(){fetch("/_state").then(function(r){return r.json()}).then(function(s){S=s;if(!user)user=S.users[0].id;if(!chan)chan=S.channels[1].id;render()}).catch(function(){})}
$("user").onchange=function(e){user=e.target.value;if(isDmChan(chan))chan="D"+user;sig="";render()};
$("f").onsubmit=function(e){e.preventDefault();var t=$("txt").value.trim();if(t){send(t);$("txt").value=""}};
$("newuser").onkeydown=function(e){if(e.key==="Enter"){post("/_user",{name:e.target.value}).then(function(r){if(r.ok){user=r.id;e.target.value="";poll()}})}};
$("rc").onclick=function(){post("/_reset-chat").then(function(){sig="";poll()})};
$("rd").onclick=function(){if(confirm("Delete all local Circles, people, rounds and pairs from your local database? Seed starters stay."))post("/_reset-data").then(function(){sig="";poll()})};
poll();setInterval(poll,1000);
</script></body></html>`;
