import { getEnv } from "./env";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_WALL_TEXT = 500;
export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export type WallPost = { id: string; circle_id: string; author_slack_id: string; type: "photo" | "highlight" | "question"; text: string | null; image_key: string | null; visible: number; created_at: string; author_name?: string };

/** Is this person in the Circle (active or paused)? The wall is for members. */
export async function isMember(circleId: string, slackUserId: string): Promise<boolean> {
  return !!(await getEnv().DB.prepare("SELECT 1 AS x FROM participants WHERE circle_id = ? AND slack_user_id = ?").bind(circleId, slackUserId).first());
}

/** Look at the first bytes, not the filename or the declared type: what the file IS decides. */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function wallPosts(circleId: string): Promise<WallPost[]> {
  const r = await getEnv().DB.prepare(
    `SELECT w.*, (SELECT display_name FROM participants p WHERE p.circle_id = w.circle_id AND p.slack_user_id = w.author_slack_id) AS author_name
       FROM circle_wall w WHERE w.circle_id = ? AND w.visible = 1 ORDER BY w.created_at DESC LIMIT 60`).bind(circleId).all();
  return r.results as WallPost[];
}
