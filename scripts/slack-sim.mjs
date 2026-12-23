// One shared stand-in for Slack, used by the interactive mock, the test suite and the guided tour.
// It only does two things: (1) builds and signs inbound requests exactly as Slack sends them, and
// (2) answers the Web API calls the app makes, with Slack's checks and error shapes.
// The app runs the same code it runs live. Nothing here is special-cased for the app.
import crypto from "node:crypto";

export const TEAM = { id: "T0MOCK001", domain: "mock-workspace" };
export const API_APP_ID = "A0MOCKAPP1";
export const BOT = { user: "U0MOCKBOT", bot_id: "B0MOCKBOT1" };
const VERIFICATION_TOKEN = "mock-verification-token"; // the deprecated `token` field. Not a secret.

const rand = (n) => crypto.randomBytes(n).toString("hex");
const digits = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
const triggerId = () => `${digits(11)}.${digits(9)}.${rand(10)}`;
const slackTs = (t = Date.now(), seq = 0) => `${Math.floor(t / 1000)}.${String(seq).padStart(6, "0")}`;

/** X-Slack-Signature = v0=HMAC-SHA256("v0:{ts}:{rawBody}"), plus X-Slack-Request-Timestamp. */
export function signHeaders(secret, rawBody, contentType = "application/x-www-form-urlencoded", ts = Math.floor(Date.now() / 1000)) {
  return {
    "x-slack-request-timestamp": String(ts),
    "x-slack-signature": "v0=" + crypto.createHmac("sha256", secret).update(`v0:${ts}:${rawBody}`).digest("hex"),
    "content-type": contentType,
  };
}

/** A slash command, with the full field set Slack sends (form-encoded). */
export function slashBody({ command = "/sip", text = "", userId, userName, channelId, channelName, responseUrl }) {
  return new URLSearchParams({
    token: VERIFICATION_TOKEN, team_id: TEAM.id, team_domain: TEAM.domain,
    channel_id: channelId, channel_name: channelName, user_id: userId, user_name: userName,
    command, text, api_app_id: API_APP_ID, is_enterprise_install: "false",
    response_url: responseUrl, trigger_id: triggerId(),
  }).toString();
}

/**
 * A block_actions interaction, shaped as Slack sends it: one `payload=` field holding JSON.
 * `message` is the message the button is on (text, blocks with their block_ids, ts) and `element` is the
 * button object taken from that message's blocks, so action_id and value are never hand-typed.
 */
export function blockActionsBody({ userId, userName, channelId, channelName = "directmessage", message, blockId, element, responseUrl, ephemeral = false }) {
  const now = Date.now();
  const payload = {
    type: "block_actions",
    user: { id: userId, username: userName, name: userName, team_id: TEAM.id },
    api_app_id: API_APP_ID,
    token: VERIFICATION_TOKEN,
    container: { type: "message", message_ts: message.ts, channel_id: channelId, is_ephemeral: ephemeral },
    trigger_id: triggerId(),
    team: { id: TEAM.id, domain: TEAM.domain },
    enterprise: null,
    is_enterprise_install: false,
    channel: { id: channelId, name: channelName },
    message: { type: "message", user: BOT.user, ts: message.ts, bot_id: BOT.bot_id, app_id: API_APP_ID, team: TEAM.id, text: message.text, blocks: message.blocks },
    state: { values: {} },
    response_url: responseUrl,
    actions: [{ action_id: element.action_id, block_id: blockId, text: element.text, value: element.value, type: element.type ?? "button", action_ts: slackTs(now, 1) }],
  };
  return new URLSearchParams({ payload: JSON.stringify(payload) }).toString();
}

/** An Events API delivery (JSON): the event_callback envelope, or the url_verification handshake. */
export function eventBody(event, extra = {}) {
  if (event === "url_verification") return JSON.stringify({ token: VERIFICATION_TOKEN, challenge: extra.challenge ?? rand(12), type: "url_verification" });
  return JSON.stringify({
    token: VERIFICATION_TOKEN, team_id: TEAM.id, api_app_id: API_APP_ID,
    event: { event_ts: slackTs(), ...event }, type: "event_callback", event_id: "Ev" + rand(5).toUpperCase(), event_time: Math.floor(Date.now() / 1000),
    authorizations: [{ enterprise_id: null, team_id: TEAM.id, user_id: BOT.user, is_bot: true, is_enterprise_install: false }], is_ext_shared_channel: false,
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FORM_TYPES = ["application/json", "application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];

/**
 * The Web API the app calls (conversations.open, chat.postMessage, users.info) and the response_url hooks.
 * `handle(req, res)` returns true when it answered the request.
 *   lookupUser(id) -> { name, display } | null     strictChannels: unknown channel ids are channel_not_found
 *   onCall(entry)  every request, for logs/inboxes  onPost(msg) a message that was posted    onResponse(entry) a response_url callback
 */
export function createSlackApi({ botToken, lookupUser = () => ({ name: "user", display: "User" }), creatorOf = () => undefined, strictChannels = false, channels = [], onCall = () => {}, onPost = () => {}, onResponse = () => {} }) {
  const state = { botToken, latency: 0, rules: [], seq: 0, channels: new Map(channels.map((c) => [c.id, { botIn: true, ...c }])), dms: new Set() };
  const nextTs = () => slackTs(Date.now(), ++state.seq % 1e6);

  const read = (req) => new Promise((resolve) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => resolve(b)); });
  const json = (res, status, obj, headers = {}) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers }); res.end(JSON.stringify(obj)); };

  /** Take the first matching error rule: { method, error, times, retryAfter, match(body) }. */
  const takeRule = (method, body) => {
    const r = state.rules.find((x) => x.times > 0 && (x.method === "*" || x.method === method) && (!x.match || x.match(body)));
    if (r) r.times--;
    return r;
  };

  const methods = {
    "conversations.open": (b) => {
      const ids = String(b.users ?? "").split(",").filter(Boolean);
      if (!ids.length) return { ok: false, error: "users_list_not_supplied" };
      for (const id of ids) if (!lookupUser(id)) return { ok: false, error: "user_not_found" };
      const id = ids.length === 1 ? "D" + ids[0] : "G" + ids.sort().join("");
      state.dms.add(id);
      return { ok: true, no_op: false, already_open: false, channel: { id } };
    },
    "chat.postMessage": (b) => {
      const ch = String(b.channel ?? "");
      if (!ch) return { ok: false, error: "channel_not_found" };
      if (typeof b.text !== "string" && !Array.isArray(b.blocks)) return { ok: false, error: "no_text" };
      const known = state.channels.get(ch);
      if (known && !known.botIn) return { ok: false, error: "not_in_channel" };
      if (!known && !state.dms.has(ch) && strictChannels) return { ok: false, error: "channel_not_found" };
      // Slack gives every block a block_id when the sender didn't.
      const blocks = Array.isArray(b.blocks) ? b.blocks.map((x) => ({ ...x, block_id: x.block_id ?? rand(4) })) : undefined;
      const ts = nextTs();
      const message = { type: "message", subtype: "bot_message", text: b.text ?? "", ts, bot_id: BOT.bot_id, app_id: API_APP_ID, ...(blocks ? { blocks } : {}) };
      onPost({ channel: ch, ts, text: message.text, blocks });
      return { ok: true, channel: ch, ts, message };
    },
    "conversations.info": (b) => {
      const ch = state.channels.get(String(b.channel ?? ""));
      const creator = ch ? ch.creator : creatorOf(String(b.channel ?? ""));
      if (!ch && creator === undefined) return { ok: false, error: "channel_not_found" };
      return { ok: true, channel: { id: String(b.channel), name: ch?.name ?? "channel", is_channel: true, is_archived: false, creator: creator ?? null } };
    },
    "users.info": (b) => {
      const u = lookupUser(String(b.user ?? ""));
      if (!u) return { ok: false, error: "user_not_found" };
      return { ok: true, user: { id: b.user, team_id: TEAM.id, name: String(u.name).toLowerCase(), deleted: false, real_name: u.display, is_bot: false, is_admin: !!u.admin, is_owner: false, is_primary_owner: false, profile: { display_name: u.display, real_name: u.display } } };
    },
  };

  async function handle(req, res) {
    const path = req.url.split("?")[0];
    const isHook = path.startsWith("/hooks/");
    const method = path.split("/").pop();
    if (req.method !== "POST" || (!isHook && !(method in methods) && !/^[a-z]+\.[A-Za-z.]+$/.test(method))) return false;
    const raw = await read(req);
    if (state.latency) await sleep(state.latency);
    const ct = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();

    if (isHook) {
      let body;
      try { body = JSON.parse(raw || "{}"); } catch { res.writeHead(400, { "content-type": "text/plain" }); res.end("invalid_payload"); return true; }
      const entry = { at: Date.now(), kind: "response_url", url: path, body, status: 200, response: "ok" };
      onCall(entry); onResponse(entry);
      res.writeHead(200, { "content-type": "text/plain" }); res.end("ok");
      return true;
    }

    let body = {};
    let early = null;
    if (!FORM_TYPES.includes(ct)) early = { status: 200, body: { ok: false, error: "invalid_post_type" } };
    else {
      try { body = ct === "application/json" ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw)); }
      catch { early = { status: 200, body: { ok: false, error: "invalid_json" } }; }
    }
    // Slack checks the token before it looks at anything else, and answers 200 with ok:false.
    if (!early) {
      const auth = req.headers["authorization"] ?? "";
      if (!auth) early = { status: 200, body: { ok: false, error: "not_authed" } };
      else if (auth !== `Bearer ${state.botToken}`) early = { status: 200, body: { ok: false, error: "invalid_auth" } };
    }
    let result = early;
    if (!result) {
      const rule = takeRule(method, body);
      if (rule?.error === "ratelimited") result = { status: 429, body: { ok: false, error: "ratelimited" }, headers: { "retry-after": String(rule.retryAfter ?? 1) } };
      else if (rule) result = { status: 200, body: { ok: false, error: rule.error } };
      else if (!(method in methods)) result = { status: 200, body: { ok: false, error: "unknown_method" } };
      else result = { status: 200, body: methods[method](body) };
    }
    onCall({ at: Date.now(), kind: "api", url: "/" + method, method, body, status: result.status, response: result.body });
    json(res, result.status, result.body, result.headers);
    return true;
  }

  return {
    handle, state,
    /** Make the next `times` matching calls fail: error "ratelimited" answers 429 with Retry-After. */
    inject: (rule) => state.rules.push({ method: "*", times: 1, ...rule }),
    clearRules: () => { state.rules.length = 0; },
    setLatency: (ms) => { state.latency = ms; },
    setBotToken: (t) => { state.botToken = t; },
    setBotInChannel: (id, botIn) => { const c = state.channels.get(id); if (c) c.botIn = botIn; },
    addChannel: (c) => state.channels.set(c.id, { botIn: true, ...c }),
  };
}
