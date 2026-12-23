import { authErrorResponse, requireSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { allow } from "@/lib/rate";
import { profileOf } from "@/lib/profile";
import { IMAGE_TYPES, MAX_PHOTO_BYTES, sniffImage } from "@/lib/wall";
import { ui } from "@/lib/copy";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

/** Your own profile photo. Identity comes from the session, never from the request. */
export async function POST(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  try {
    const session = await requireSession();
    const env = getEnv();
    const old = await profileOf(session.slackUserId);

    if (ct.includes("application/json")) {
      const body = (await req.json()) as { remove?: unknown };
      if (body.remove !== true) return bad("Nothing to do");
      if (old?.photo_key) await env.BUCKET.delete(old.photo_key).catch(() => {});
      await env.DB.prepare("UPDATE profiles SET photo_key = NULL, updated_at = ? WHERE slack_user_id = ?").bind(new Date().toISOString(), session.slackUserId).run();
      return Response.json({ ok: true });
    }
    if (!ct.includes("multipart/form-data")) return bad("Expected a form", 415);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 64 * 1024) return bad(ui.errors.tooBig, 413);

    const file = (await req.formData()).get("photo");
    if (!(file instanceof File) || file.size === 0) return bad(ui.errors.notImage);
    if (file.size > MAX_PHOTO_BYTES) return bad(ui.errors.tooBig, 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_PHOTO_BYTES) return bad(ui.errors.tooBig, 413);
    const kind = sniffImage(bytes);
    // Both the declared type and the real bytes must be an allowed image.
    if (!kind || !IMAGE_TYPES[file.type] || file.type !== kind) return bad(ui.errors.notImage, 415);
    if (!(await allow(`profile:${session.slackUserId}`, 10, 3600))) return bad(ui.errors.tooMany, 429);

    const key = `profile/${session.slackUserId}/${crypto.randomUUID()}.${IMAGE_TYPES[kind]}`;
    await env.BUCKET.put(key, bytes, { httpMetadata: { contentType: kind } });
    await env.DB.prepare("INSERT INTO profiles (slack_user_id, photo_key, updated_at) VALUES (?, ?, ?) ON CONFLICT(slack_user_id) DO UPDATE SET photo_key = excluded.photo_key, updated_at = excluded.updated_at")
      .bind(session.slackUserId, key, new Date().toISOString()).run();
    if (old?.photo_key) await env.BUCKET.delete(old.photo_key).catch(() => {});
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e);
  }
}
