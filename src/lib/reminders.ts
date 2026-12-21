import { getEnv } from "./env";
import { dm } from "./slack";
import { slackCopy } from "./copy";
import type { Circle, Participant } from "./db";

/** Button action ids. The button value is the participant id. */
export const ACTION = { skip: "skip_next", pause: "pause_me", stay: "stay_in" } as const;

export type ReminderResult =
  | { status: "reminded"; circleId: string; circleName: string; sent: number; failed: number }
  | { status: "paused" | "missing" | "error"; circleId: string };

export function reminderBlocks(text: string, participantId: string) {
  const btn = (action_id: string, label: string) => ({ type: "button", action_id, value: participantId, text: { type: "plain_text", text: label } });
  return [
    { type: "section", text: { type: "mrkdwn", text } },
    { type: "actions", elements: [btn(ACTION.skip, slackCopy.reminderButtons.skip), btn(ACTION.pause, slackCopy.reminderButtons.pause), btn(ACTION.stay, slackCopy.reminderButtons.stay)] },
  ];
}

/** Weekday name of the pairing day: today plus the Circle's lead time. */
function pairingDay(leadDays: number): string {
  return new Date(Date.now() + leadDays * 86400000).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/** DM every active person in a Circle: skip the next round, pause, or stay in. Private, never a visible refusal. */
export async function remindCircle(circleId: string, day?: string): Promise<ReminderResult> {
  const db = getEnv().DB;
  const circle = await db.prepare("SELECT * FROM circles WHERE id = ?").bind(circleId).first<Circle>();
  if (!circle) return { status: "missing", circleId };
  if (circle.status !== "active") return { status: "paused", circleId };
  const people = (await db.prepare("SELECT * FROM participants WHERE circle_id = ? AND status = 'active'").bind(circleId).all()).results as Participant[];
  const text = slackCopy.reminder(day ?? pairingDay(circle.reminder_lead_days));
  let sent = 0, failed = 0;
  for (const p of people) {
    try { await dm(p.slack_user_id, text, reminderBlocks(text, p.id)); sent++; } catch { failed++; }
  }
  return { status: "reminded", circleId, circleName: circle.name, sent, failed };
}
