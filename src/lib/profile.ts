import { getEnv } from "./env";
import { isOrganizer } from "./rounds";
import type { Circle } from "./db";

export type Profile = { slack_user_id: string; photo_key: string | null; updated_at: string };

export async function profileOf(slackUserId: string): Promise<Profile | null> {
  return getEnv().DB.prepare("SELECT * FROM profiles WHERE slack_user_id = ?").bind(slackUserId).first<Profile>();
}

/** Which of these people have a photo? */
export async function peopleWithPhotos(slackUserIds: string[]): Promise<Set<string>> {
  if (!slackUserIds.length) return new Set();
  const rows = (await getEnv().DB.prepare(`SELECT slack_user_id FROM profiles WHERE photo_key IS NOT NULL AND slack_user_id IN (${slackUserIds.map(() => "?").join(",")})`).bind(...slackUserIds).all()).results as { slack_user_id: string }[];
  return new Set(rows.map((r) => r.slack_user_id));
}

/**
 * A photo is for people who share a Circle with its owner, or who organize a Circle the owner is in.
 * Everyone else gets a 404, so a profile can't be read by guessing a Slack ID.
 */
export async function canSeePhoto(viewer: string, owner: string): Promise<boolean> {
  if (viewer === owner) return true;
  const db = getEnv().DB;
  const shared = await db.prepare("SELECT 1 AS x FROM participants a JOIN participants b ON a.circle_id = b.circle_id WHERE a.slack_user_id = ? AND b.slack_user_id = ? LIMIT 1").bind(viewer, owner).first();
  if (shared) return true;
  const circles = (await db.prepare("SELECT c.* FROM circles c JOIN participants p ON p.circle_id = c.id WHERE p.slack_user_id = ?").bind(owner).all()).results as Circle[];
  return circles.some((c) => isOrganizer(c, viewer));
}
