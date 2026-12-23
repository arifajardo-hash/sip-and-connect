import { getSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { canSeePhoto, profileOf } from "@/lib/profile";

/** Photos aren't public: R2 objects stream through here, only to people who share a Circle with the owner. */
export async function GET(_req: Request, ctx: { params: Promise<{ slackId: string }> }) {
  const { slackId } = await ctx.params;
  const session = await getSession();
  if (!session) return new Response("Sign in with a fresh link", { status: 401 });
  const profile = await profileOf(slackId);
  if (!profile?.photo_key || !(await canSeePhoto(session.slackUserId, slackId))) return new Response("Not found", { status: 404 });
  const obj = await getEnv().BUCKET.get(profile.photo_key);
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
