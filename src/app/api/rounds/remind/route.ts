import { slackEnabled, slackOff } from "@/lib/mode";
import { remindCircle, type ReminderResult } from "@/lib/reminders";
import { readTarget, secretOk } from "@/lib/scheduler";

/**
 * Called by a scheduled Slack Workflow, `reminder_lead_days` before the pairing run. Header: x-run-secret.
 * Body: same as /api/rounds/run, plus an optional `day` (for example "Friday") to name the pairing day.
 */
export async function POST(req: Request) {
  if (!slackEnabled()) return slackOff();
  if (!(await secretOk(req))) return new Response("Unauthorized", { status: 401 });
  const t = await readTarget(req);
  if (t instanceof Response) return t;
  const day = typeof t.body.day === "string" && t.body.day.trim() ? t.body.day.trim().slice(0, 20) : undefined;
  const results: ReminderResult[] = [];
  for (const id of t.ids) {
    try { results.push(await remindCircle(id, day)); } catch { results.push({ status: "error", circleId: id }); }
  }
  return Response.json({ results });
}
