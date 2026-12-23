import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, getSession, sessionCookieOptions, signSession } from "@/lib/auth";
import { addParticipant } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { slackEnabled, webOff } from "@/lib/mode";
import { allow } from "@/lib/rate";
import { cleanHandle, cleanText, isWebId, newWebId } from "@/lib/web";

/**
 * Web-only pilot: start a Circle without Slack. Whoever creates it is its organizer, identified by a signed session
 * cookie. They are also added as the first person in it, so they can edit their own intro like everyone else.
 */
export async function POST(req: Request) {
  if (slackEnabled()) return webOff();
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  const ip = (await headers()).get("cf-connecting-ip") ?? (await headers()).get("x-forwarded-for") ?? "local";

  const b = (await req.json().catch(() => ({}))) as { name?: unknown; yourName?: unknown; handle?: unknown };
  const name = cleanText(b.name, 60, 1), yourName = cleanText(b.yourName, 60, 1), handle = cleanHandle(b.handle);
  if (!name) return Response.json({ error: "Give the Circle a name (up to 60 characters)." }, { status: 400 });
  if (!yourName) return Response.json({ error: "Tell us your name (up to 60 characters)." }, { status: 400 });
  if (handle === undefined) return Response.json({ error: "A Slack handle can use letters, numbers, dots, dashes and underscores." }, { status: 400 });

  if (!(await allow(`web-create:${ip}`, 10, 3600))) return Response.json({ error: "A lot of Circles from here. Try again in a bit." }, { status: 429 });

  // Someone already signed in on the web keeps their identity, so one person can run more than one Circle.
  const s = await getSession();
  const me = s && isWebId(s.slackUserId) ? s.slackUserId : newWebId(handle);
  const id = crypto.randomUUID();
  await getEnv().DB.prepare("INSERT INTO circles (id, name, slack_channel_id, organizer_slack_ids, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, name, `web:${id}`, JSON.stringify([me]), new Date().toISOString()).run();
  await addParticipant(id, me, yourName);
  (await cookies()).set(SESSION_COOKIE, await signSession(me), sessionCookieOptions());
  return Response.json({ ok: true, circleId: id }, { status: 201 });
}
