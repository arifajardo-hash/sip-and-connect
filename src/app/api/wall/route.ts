import { authErrorResponse, requireSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { allow } from "@/lib/rate";
import { IMAGE_TYPES, isMember, MAX_PHOTO_BYTES, MAX_WALL_TEXT, sniffImage, type WallPost } from "@/lib/wall";
import { isOrganizer } from "@/lib/rounds";
import { ui } from "@/lib/copy";
import type { Circle } from "@/lib/db";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

/** Hide (and, for a photo, delete the file of) a post. The author or the Circle's organizer can. */
async function hide(session: { slackUserId: string }, id: unknown) {
  if (typeof id !== "string") return bad("Missing post");
  const db = getEnv().DB;
  const post = await db.prepare("SELECT * FROM circle_wall WHERE id = ?").bind(id).first<WallPost>();
  if (!post) return bad("Not found", 404);
  const circle = await db.prepare("SELECT * FROM circles WHERE id = ?").bind(post.circle_id).first<Circle>();
  if (post.author_slack_id !== session.slackUserId && !(circle && isOrganizer(circle, session.slackUserId))) return bad("Not yours to change", 403);
  await db.prepare("UPDATE circle_wall SET visible = 0 WHERE id = ?").bind(id).run();
  if (post.image_key) await getEnv().BUCKET.delete(post.image_key).catch(() => {});
  return Response.json({ ok: true });
}

export async function POST(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  try {
    const session = await requireSession();

    if (ct.includes("application/json")) {
      const body = (await req.json()) as { hide?: unknown };
      return hide(session, body.hide);
    }
    if (!ct.includes("multipart/form-data")) return bad("Expected a form", 415);
    // Refuse a huge upload before reading it. (Content-Length can lie, so the real size is checked below too.)
    if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 64 * 1024) return bad(ui.errors.tooBig, 413);

    const form = await req.formData();
    const circleId = form.get("circleId");
    const type = form.get("type");
    const text = String(form.get("text") ?? "").trim();
    if (typeof circleId !== "string" || (type !== "photo" && type !== "highlight" && type !== "question")) return bad("Bad post");
    // Authorization from the session: only members post to their Circle's wall.
    if (!(await isMember(circleId, session.slackUserId))) return bad("Not in this Circle", 403);
    if (text.length > MAX_WALL_TEXT) return bad(`Keep it under ${MAX_WALL_TEXT} characters`);
    if (type !== "photo" && !text) return bad(ui.errors.noText);

    const db = getEnv().DB;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    let imageKey: string | null = null;
    // Count only posts that passed every check, so a rejected upload doesn't use up someone's allowance.
    const limited = () => allow(`wall:${session.slackUserId}`, 20, 3600).then((ok) => !ok);

    if (type === "photo") {
      const file = form.get("photo");
      if (!(file instanceof File) || file.size === 0) return bad(ui.errors.notImage);
      if (file.size > MAX_PHOTO_BYTES) return bad(ui.errors.tooBig, 413);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > MAX_PHOTO_BYTES) return bad(ui.errors.tooBig, 413);
      const kind = sniffImage(bytes);
      // Both the declared type and the real bytes must be an allowed image.
      if (!kind || !IMAGE_TYPES[file.type] || file.type !== kind) return bad(ui.errors.notImage, 415);
      if (await limited()) return bad(ui.errors.tooMany, 429);
      imageKey = `wall/${circleId}/${crypto.randomUUID()}.${IMAGE_TYPES[kind]}`;
      await getEnv().BUCKET.put(imageKey, bytes, { httpMetadata: { contentType: kind } });
    }

    if (type !== "photo" && (await limited())) return bad(ui.errors.tooMany, 429);
    const stmts = [db.prepare("INSERT INTO circle_wall (id, circle_id, author_slack_id, type, text, image_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, circleId, session.slackUserId, type, text || null, imageKey, now)];
    // A question can also join the Circle's own conversation starters, if the author ticks the box.
    if (type === "question" && form.get("asStarter") === "on") {
      stmts.push(db.prepare("INSERT INTO conversation_starters (id, text, category, source, author_slack_id, circle_id) VALUES (?, ?, 'community', 'community', ?, ?)").bind(crypto.randomUUID(), text, session.slackUserId, circleId));
    }
    await db.batch(stmts);
    return Response.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    return authErrorResponse(e);
  }
}
