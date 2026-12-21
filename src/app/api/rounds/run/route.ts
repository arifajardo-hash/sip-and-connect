import { runRound, type RoundResult } from "@/lib/rounds";
import { readTarget, secretOk } from "@/lib/scheduler";

/**
 * Called by a scheduled Slack Workflow. Header: x-run-secret.
 * Body (JSON or form): cadence=weekly|biweekly pairs every active Circle on that cadence,
 * or circleId=<id> pairs one Circle. Manual Circles never run from a cadence.
 */
export async function POST(req: Request) {
  if (!(await secretOk(req))) return new Response("Unauthorized", { status: 401 });
  const t = await readTarget(req);
  if (t instanceof Response) return t;
  const results: RoundResult[] = [];
  for (const id of t.ids) {
    try { results.push(await runRound(id, { force: t.force })); } catch { results.push({ status: "error", circleId: id }); }
  }
  return Response.json({ results });
}
