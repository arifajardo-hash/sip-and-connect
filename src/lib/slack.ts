import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getEnv } from "./env";

const MAX_SKEW_SECONDS = 5 * 60;
const enc = new TextEncoder();

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 || /[^0-9a-f]/i.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * Verify Slack's v0 HMAC over the RAW body. Read `await req.text()` first and pass it in:
 * never call req.json() or parse the form before this returns true.
 */
export async function verifySlackSignature(req: Request, rawBody: string): Promise<boolean> {
  const ts = req.headers.get("x-slack-request-timestamp");
  const sig = req.headers.get("x-slack-signature");
  if (!ts || !sig?.startsWith("v0=")) return false;
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(age) || age > MAX_SKEW_SECONDS) return false;
  const sigBytes = hexToBytes(sig.slice(3));
  if (!sigBytes) return false;
  const secret = getEnv().SLACK_SIGNING_SECRET;
  if (!secret) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  // subtle.verify compares in constant time
  return crypto.subtle.verify("HMAC", key, sigBytes, enc.encode(`v0:${ts}:${rawBody}`));
}

/** Slack needs a 200 within 3 seconds, so slow work runs after the ack. */
export function afterAck(work: Promise<unknown>): void {
  const settled = work.catch(() => { /* handlers report their own failures to the user */ });
  try {
    getCloudflareContext().ctx.waitUntil(settled);
  } catch {
    void settled;
  }
}

const apiBase = () => (getEnv().SLACK_API_URL ?? "https://slack.com/api").replace(/\/+$/, "");

async function api<T = Record<string, unknown>>(method: string, body: Record<string, unknown>, retried = false): Promise<T> {
  // Web-only mode: no token means no Slack call, ever.
  if (!getEnv().SLACK_BOT_TOKEN) throw new Error(`slack ${method}: not_configured`);
  const res = await fetch(`${apiBase()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", Authorization: `Bearer ${getEnv().SLACK_BOT_TOKEN}` },
    body: JSON.stringify(body),
  });
  // Slack answers a rate limit with 429 and Retry-After (seconds). Wait that long (at most 5s), once, then try again.
  if (res.status === 429 && !retried) {
    const wait = Math.min(Math.max(Number(res.headers.get("retry-after")) || 1, 1), 5);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return api<T>(method, body, true);
  }
  const json = (await res.json().catch(() => ({ ok: false, error: `http_${res.status}` }))) as { ok: boolean; error?: string } & T;
  if (!json.ok) throw new Error(`slack ${method}: ${json.error ?? "failed"}`);
  return json;
}

/** Open (or find) the DM with a user and post to it. */
export async function dm(userId: string, text: string, blocks?: unknown[]): Promise<void> {
  const { channel } = await api<{ channel: { id: string } }>("conversations.open", { users: userId });
  await api("chat.postMessage", { channel: channel.id, text, ...(blocks ? { blocks } : {}) });
}

/** Slack mrkdwn treats & < > as markup. Escape anything a person typed before it goes into a message. */
export function slackEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function postToChannel(channel: string, text: string): Promise<void> {
  await api("chat.postMessage", { channel, text });
}

/**
 * Who may start a Circle in a channel: the channel's creator or a workspace admin/owner. Slack's public API does not
 * list channel managers, so those two are what the bot can verify. Fails closed: if either lookup fails, nobody passes.
 */
export async function canStartCircle(channelId: string, userId: string): Promise<{ ok: boolean; creator?: string; error?: boolean }> {
  try {
    const [{ channel }, { user }] = await Promise.all([
      api<{ channel: { creator?: string } }>("conversations.info", { channel: channelId }),
      api<{ user: { is_admin?: boolean; is_owner?: boolean; is_primary_owner?: boolean } }>("users.info", { user: userId }),
    ]);
    const admin = !!(user.is_admin || user.is_owner || user.is_primary_owner);
    return { ok: channel.creator === userId || admin, creator: channel.creator };
  } catch {
    return { ok: false, error: true };
  }
}

export async function displayName(userId: string, fallback: string): Promise<string> {
  try {
    const { user } = await api<{ user: { name?: string; real_name?: string; profile?: { display_name?: string; real_name?: string } } }>("users.info", { user: userId });
    return user.profile?.display_name || user.profile?.real_name || user.real_name || user.name || fallback;
  } catch {
    return fallback;
  }
}

/**
 * response_url comes in the signed body, but only follow it if it points at Slack. When SLACK_API_URL is set
 * (the local stand-in for Slack), that host's /hooks/ path counts too. Unset it and only hooks.slack.com works.
 */
function allowedResponseUrl(url: string): boolean {
  if (url.startsWith("https://hooks.slack.com/")) return true;
  const mock = getEnv().SLACK_API_URL;
  return !!mock && url.startsWith(new URL(mock).origin + "/hooks/");
}

/** Reply through a response_url. `replace` swaps out the message a button was on (and its buttons). */
export async function respond(responseUrl: string, text: string, inChannel = false, replace = false, blocks?: unknown[]): Promise<void> {
  if (!allowedResponseUrl(responseUrl)) return;
  await fetch(responseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(replace ? { replace_original: true, text, ...(blocks ? { blocks } : {}) } : { response_type: inChannel ? "in_channel" : "ephemeral", text }),
  });
}
