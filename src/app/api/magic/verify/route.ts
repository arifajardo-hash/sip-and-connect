import { NextResponse } from "next/server";
import { SESSION_COOKIE, consumeNonce, sessionCookieOptions, signSession, verifyMagicToken } from "@/lib/auth";
import { getEnv } from "@/lib/env";

function appUrl(path: string): URL {
  const base = getEnv().APP_BASE_URL.replace(/\/+$/, "") + "/";
  return new URL(path.replace(/^\//, ""), base);
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token");
  const claims = token ? await verifyMagicToken(token) : null;
  // Same response for bad, expired, tampered and reused links.
  if (!claims || !(await consumeNonce(claims.jti))) {
    return NextResponse.redirect(appUrl("/link-expired"), 303);
  }
  const res = NextResponse.redirect(appUrl(claims.dest), 303);
  res.cookies.set(SESSION_COOKIE, await signSession(claims.sub), sessionCookieOptions());
  res.headers.set("Cache-Control", "no-store");
  return res;
}
