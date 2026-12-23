import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, getSession, sessionCookieOptions, signSession } from "@/lib/auth";
import { addParticipant, circleById } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { slackEnabled, webOff } from "@/lib/mode";
import { allow } from "@/lib/rate";
import { MAX_INTRO, cleanHandle, cleanText, isWebId, newWebId } from "@/lib/web";

/** Web-only pilot: join a Circle from its public link. Sets a session, so the person lands on /me. */
export async function POST(req: Request) {
  if (slackEnabled()) return webOff();
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  const ip = (await headers()).get("cf-connecting-ip") ?? (await headers()).get("x-forwarded-for") ?? "local";

  const b = (await req.json().catch(() => ({}))) as { circleId?: unknown; name?: unknown; intro?: unknown; handle?: unknown };
  if (typeof b.circleId !== "string") return Response.json({ error: "Missing Circle" }, { status: 400 });
  const name = cleanText(b.name, 60, 1), intro = cleanText(b.intro ?? "", MAX_INTRO), handle = cleanHandle(b.handle);
  if (!name) return Response.json({ error: "Tell us your name (up to 60 characters)." }, { status: 400 });
  if (intro === null) return Response.json({ error: `Keep your intro under ${MAX_INTRO} characters.` }, { status: 400 });
  if (handle === undefined) return Response.json({ error: "A Slack handle can use letters, numbers, dots, dashes and underscores." }, { status: 400 });

  const circle = await circleById(b.circleId);
  if (!circle || !circle.slack_channel_id.startsWith("web:")) return Response.json({ error: "We can't find that Circle. Check the link." }, { status: 404 });

  if (!(await allow(`web-join:${ip}`, 30, 3600))) return Response.json({ error: "A lot of joins from here. Try again in a bit." }, { status: 429 });

  const s = await getSession();
  const me = s && isWebId(s.slackUserId) ? s.slackUserId : newWebId(handle);
  const created = await addParticipant(circle.id, me, name);
  // Already in (same browser joined before): update what they wrote instead of making a second row.
  if (!created) await getEnv().DB.prepare("UPDATE participants SET display_name = ?, intro = ? WHERE circle_id = ? AND slack_user_id = ?").bind(name, intro, circle.id, me).run();
  else if (intro) await getEnv().DB.prepare("UPDATE participants SET intro = ? WHERE circle_id = ? AND slack_user_id = ?").bind(intro, circle.id, me).run();
  (await cookies()).set(SESSION_COOKIE, await signSession(me), sessionCookieOptions());
  return Response.json({ ok: true, created }, { status: 201 });
}
