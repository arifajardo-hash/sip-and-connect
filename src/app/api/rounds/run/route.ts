import { getEnv } from "@/lib/env";
import { circleIdsForCadence, runRound, type RoundResult } from "@/lib/rounds";

const enc = new TextEncoder();

/** Compare the shared secret without leaking timing: hash both sides, then compare the digests. */
async function secretOk(req: Request): Promise<boolean> {
  const want = getEnv().RUN_SECRET;
  const got = req.headers.get("x-run-secret");
  if (!want || !got) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(want)), crypto.subtle.digest("SHA-256", enc.encode(got))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

/**
 * Called by a scheduled Slack Workflow. Header: x-run-secret.
 * Body (JSON or form): cadence=weekly|biweekly pairs every active Circle on that cadence,
 * or circleId=<id> pairs one Circle. Manual Circles never run from a cadence.
 */
export async function POST(req: Request) {
  if (!(await secretOk(req))) return new Response("Unauthorized", { status: 401 });
  let p: Record<string, unknown> = {};
  try {
    const raw = await req.text();
    p = (req.headers.get("content-type") ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const circleId = typeof p.circleId === "string" ? p.circleId : "";
  const cadence = typeof p.cadence === "string" ? p.cadence : "";

  let ids: string[];
  let force = false;
  if (circleId) { ids = [circleId]; force = true; }
  else if (cadence === "weekly" || cadence === "biweekly") ids = await circleIdsForCadence(cadence);
  else return Response.json({ error: "Send cadence=weekly, cadence=biweekly or a circleId. Manual Circles only run from /sip run." }, { status: 400 });

  const results: RoundResult[] = [];
  for (const id of ids) {
    try { results.push(await runRound(id, { force })); } catch { results.push({ status: "error", circleId: id }); }
  }
  return Response.json({ results });
}
