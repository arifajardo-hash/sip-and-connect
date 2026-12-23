import { slackEnabled, slackOff } from "@/lib/mode";
import { askForFeedback, type FeedbackResult } from "@/lib/feedback";
import { readTarget, secretOk } from "@/lib/scheduler";

/**
 * Called by a scheduled Slack Workflow some time after the pairing run. Header: x-run-secret.
 * Body: same as /api/rounds/run (cadence=weekly|biweekly, or circleId). Asks each person in the latest round
 * "did you connect?" once.
 */
export async function POST(req: Request) {
  if (!slackEnabled()) return slackOff();
  if (!(await secretOk(req))) return new Response("Unauthorized", { status: 401 });
  const t = await readTarget(req);
  if (t instanceof Response) return t;
  const results: FeedbackResult[] = [];
  for (const id of t.ids) {
    try { results.push(await askForFeedback(id)); } catch { results.push({ status: "error", circleId: id }); }
  }
  return Response.json({ results });
}
