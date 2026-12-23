import { slackEnabled } from "./mode";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getEnv } from "./env";

const MAGIC_TTL_SECONDS = 15 * 60;
/** Slack mode: 30 minutes, since a fresh link is one command away. Web-only mode has no links to re-issue, so a session lasts two weeks. */
const sessionTtl = () => (slackEnabled() ? 30 * 60 : 14 * 24 * 3600);
export const SESSION_COOKIE = "sc_session";

// Pages a magic link may land on. The destination is a claim inside the signed token.
const ALLOWED_DESTS = ["/me", "/dashboard"];
const WALL_DEST = /^\/(wall|circle)\/[A-Za-z0-9_-]+$/; // a Circle's wall, or its setup page

export function isAllowedDest(dest: unknown): dest is string {
  return typeof dest === "string" && (ALLOWED_DESTS.includes(dest) || WALL_DEST.test(dest));
}

const key = (secret: string) => new TextEncoder().encode(secret);

export type MagicClaims = { sub: string; dest: string; jti: string };

/** Sign a single-use, 15-minute magic-link token. */
export async function signMagicToken(sub: string, dest: string): Promise<string> {
  if (!isAllowedDest(dest)) throw new Error("Destination not allowed");
  const { MAGIC_LINK_SECRET } = getEnv();
  return new SignJWT({ dest })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setAudience("magic")
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${MAGIC_TTL_SECONDS}s`)
    .sign(key(MAGIC_LINK_SECRET));
}

/** Full magic-link URL for a Slack DM. */
export async function buildMagicLink(sub: string, dest: string): Promise<string> {
  const token = await signMagicToken(sub, dest);
  const base = getEnv().APP_BASE_URL.replace(/\/+$/, "");
  return `${base}/api/magic/verify?token=${encodeURIComponent(token)}`;
}

/** Check signature, expiry, audience and destination. Returns null on any failure. */
export async function verifyMagicToken(token: string): Promise<MagicClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(getEnv().MAGIC_LINK_SECRET), {
      algorithms: ["HS256"],
      audience: "magic",
    });
    const { sub, jti, dest } = payload as { sub?: string; jti?: string; dest?: unknown };
    if (!sub || !jti || !isAllowedDest(dest)) return null;
    return { sub, jti, dest };
  } catch {
    return null;
  }
}

/**
 * Mark a link used. Returns false if it was already used.
 * KV is eventually consistent, so this is best-effort single-use; the 15-minute
 * expiry and the short session bound the risk.
 */
export async function consumeNonce(jti: string): Promise<boolean> {
  const { KV } = getEnv();
  const k = `nonce:${jti}`;
  if (await KV.get(k)) return false;
  await KV.put(k, "1", { expirationTtl: MAGIC_TTL_SECONDS + 60 });
  return true;
}

export async function signSession(sub: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setAudience("session")
    .setIssuedAt()
    .setExpirationTime(`${sessionTtl()}s`)
    .sign(key(getEnv().MAGIC_LINK_SECRET));
}

export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: sessionTtl(),
});

export type Session = { slackUserId: string };

/** Verified identity from the session cookie, or null. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(getEnv().MAGIC_LINK_SECRET), {
      algorithms: ["HS256"],
      audience: "session",
    });
    return payload.sub ? { slackUserId: payload.sub } : null;
  } catch {
    return null;
  }
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** Guard for mutating routes: identity always comes from the verified session. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new AuthError(401, "Sign in with a fresh link from Slack");
  return s;
}

/** Guard: the session user must be an organizer of this Circle. */
export async function requireOrganizer(circleId: string): Promise<Session> {
  const s = await requireSession();
  const row = await getEnv()
    .DB.prepare("SELECT organizer_slack_ids FROM circles WHERE id = ?")
    .bind(circleId)
    .first<{ organizer_slack_ids: string }>();
  const organizers: string[] = row ? JSON.parse(row.organizer_slack_ids) : [];
  if (!organizers.includes(s.slackUserId)) throw new AuthError(403, "Organizers only");
  return s;
}

/** Turn an AuthError into a JSON response; rethrow anything else. */
export function authErrorResponse(e: unknown): Response {
  if (e instanceof AuthError) return Response.json({ error: e.message }, { status: e.status });
  throw e;
}
