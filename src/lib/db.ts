import { getEnv } from "./env";

export type Circle = { id: string; name: string; slack_channel_id: string; organizer_slack_ids: string; cadence: string; reminder_lead_days: number; status: string };
export type Participant = { id: string; slack_user_id: string; display_name: string; circle_id: string; intro: string; status: "active" | "paused"; opt_out_next_round: number };
export type ParticipantInCircle = Participant & { circle_name: string };

const db = () => getEnv().DB;
const now = () => new Date().toISOString();

export function circleById(id: string) {
  return db().prepare("SELECT * FROM circles WHERE id = ?").bind(id).first<Circle>();
}

export function circleByChannel(channelId: string) {
  return db().prepare("SELECT * FROM circles WHERE slack_channel_id = ?").bind(channelId).first<Circle>();
}

/** Returns the new Circle, or null if this channel already has one (the UNIQUE constraint decides). */
export async function createCircle(channelId: string, name: string, organizerSlackId: string): Promise<Circle | null> {
  const id = crypto.randomUUID();
  const r = await db()
    .prepare("INSERT INTO circles (id, name, slack_channel_id, organizer_slack_ids, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(slack_channel_id) DO NOTHING")
    .bind(id, name, channelId, JSON.stringify([organizerSlackId]), now())
    .run();
  return r.meta.changes ? circleByChannel(channelId) : null;
}

/** One participant per person per Circle. Returns whether this call created the row. */
export async function addParticipant(circleId: string, slackUserId: string, displayName: string): Promise<boolean> {
  const r = await db()
    .prepare("INSERT INTO participants (id, slack_user_id, display_name, circle_id, opted_in_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(circle_id, slack_user_id) DO NOTHING")
    .bind(crypto.randomUUID(), slackUserId, displayName, circleId, now())
    .run();
  return r.meta.changes > 0;
}

export async function participantsForUser(slackUserId: string): Promise<ParticipantInCircle[]> {
  const r = await db()
    .prepare("SELECT p.*, c.name AS circle_name FROM participants p JOIN circles c ON c.id = p.circle_id WHERE p.slack_user_id = ? ORDER BY p.opted_in_at")
    .bind(slackUserId)
    .all();
  return r.results as ParticipantInCircle[];
}

export function participantById(id: string) {
  return db().prepare("SELECT * FROM participants WHERE id = ?").bind(id).first<Participant>();
}

export async function updateParticipant(id: string, patch: { intro?: string; status?: "active" | "paused"; optOutNextRound?: boolean }) {
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (patch.intro !== undefined) { sets.push("intro = ?"); vals.push(patch.intro); }
  if (patch.status !== undefined) { sets.push("status = ?"); vals.push(patch.status); }
  if (patch.optOutNextRound !== undefined) { sets.push("opt_out_next_round = ?"); vals.push(patch.optOutNextRound ? 1 : 0); }
  if (!sets.length) return;
  await db().prepare(`UPDATE participants SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
}
