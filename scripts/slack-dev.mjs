// Local Slack bridge using Socket Mode: no public URL needed.
// Slack -> websocket -> this script -> signed POST to your local app.
// Reads secrets from .dev.vars and never prints them.
import crypto from "node:crypto";
import { readDevVars } from "./lib.mjs";

const v = readDevVars();
const need = ["SLACK_APP_TOKEN", "SLACK_SIGNING_SECRET", "SLACK_BOT_TOKEN"];
const missing = need.filter((k) => !v[k]);
if (missing.length) {
  console.error(`Missing in .dev.vars: ${missing.join(", ")}`);
  process.exit(1);
}
if (v.SLACK_API_URL) {
  console.error("SLACK_API_URL is set, so the app would talk to the fake Slack. Remove it from .dev.vars to use real Slack.");
  process.exit(1);
}
const target = (v.LOCAL_APP_URL || v.APP_BASE_URL || "http://localhost:3100").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(target)) {
  console.error(`Refusing to forward to ${target}. This script only forwards to localhost.`);
  process.exit(1);
}

function sign(body) {
  const ts = Math.floor(Date.now() / 1000).toString();
  const sig = "v0=" + crypto.createHmac("sha256", v.SLACK_SIGNING_SECRET).update(`v0:${ts}:${body}`).digest("hex");
  return { "x-slack-request-timestamp": ts, "x-slack-signature": sig };
}

async function forward(path, body, contentType) {
  try {
    const res = await fetch(target + path, {
      method: "POST",
      headers: { "content-type": contentType, ...sign(body) },
      body,
    });
    console.log(`-> ${path} ${res.status}`);
  } catch (e) {
    console.error(`-> ${path} failed: ${e.cause?.code || e.message}. Is "npm run dev" running at ${target}?`);
  }
}

async function connect() {
  const r = await fetch("https://slack.com/api/apps.connections.open", {
    method: "POST",
    headers: { authorization: `Bearer ${v.SLACK_APP_TOKEN}`, "content-type": "application/x-www-form-urlencoded" },
  });
  const j = await r.json();
  if (!j.ok) {
    console.error(`Slack refused the connection: ${j.error}. Check SLACK_APP_TOKEN and that Socket Mode is on.`);
    process.exit(1);
  }
  const ws = new WebSocket(j.url);
  ws.onopen = () => console.log(`Connected to Slack. Forwarding to ${target}. Try /sip in your test channel.`);
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.type === "disconnect") return ws.close();
    if (!m.envelope_id) return; // hello, etc.
    ws.send(JSON.stringify({ envelope_id: m.envelope_id })); // ack within 3s
    if (m.type === "slash_commands") {
      forward("/api/slack/commands", new URLSearchParams(m.payload).toString(), "application/x-www-form-urlencoded");
    } else if (m.type === "interactive") {
      forward("/api/slack/interactivity", new URLSearchParams({ payload: JSON.stringify(m.payload) }).toString(), "application/x-www-form-urlencoded");
    } else if (m.type === "events_api") {
      forward("/api/slack/events", JSON.stringify(m.payload), "application/json");
    }
  };
  ws.onclose = () => {
    console.log("Connection closed. Reconnecting in 2s...");
    setTimeout(() => connect().catch((e) => console.error(e.message)), 2000);
  };
  ws.onerror = () => {};
}

connect().catch((e) => { console.error(e.message); process.exit(1); });
