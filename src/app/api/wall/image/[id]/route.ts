import { getSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { isMember, type WallPost } from "@/lib/wall";

/**
 * Photos are not public: R2 objects stream through here. Only a member of the post's Circle can see one
 * (a tighter rule than "anyone", since the wall is for the Circle).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await getSession();
  if (!session) return new Response("Sign in with a fresh link", { status: 401 });
  const post = await getEnv().DB.prepare("SELECT * FROM circle_wall WHERE id = ? AND visible = 1 AND image_key IS NOT NULL").bind(id).first<WallPost>();
  if (!post?.image_key || !(await isMember(post.circle_id, session.slackUserId))) return new Response("Not found", { status: 404 });
  const obj = await getEnv().BUCKET.get(post.image_key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline",
    },
  });
}
