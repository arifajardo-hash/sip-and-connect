import { getEnv } from "./env";
import { circleIdsForCadence } from "./rounds";

const enc = new TextEncoder();

/** Compare the shared secret without leaking timing: hash both sides, then compare the digests. */
export async function secretOk(req: Request): Promise<boolean> {
  const want = getEnv().RUN_SECRET;
  const got = req.headers.get("x-run-secret");
  if (!want || !got) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(want)), crypto.subtle.digest("SHA-256", enc.encode(got))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

export type Target = { ids: string[]; force: boolean; body: Record<string, unknown> };

/**
 * Read which Circles a scheduled call is for: `circleId=<id>` for one, or `cadence=weekly|biweekly`.
 * Manual Circles never come from a cadence. Returns a Response to send back when the request is not valid.
 */
export async function readTarget(req: Request): Promise<Target | Response> {
  let body: Record<string, unknown> = {};
  try {
    const raw = await req.text();
    body = (req.headers.get("content-type") ?? "").includes("json") ? JSON.parse(raw || "{}") : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const circleId = typeof body.circleId === "string" ? body.circleId : "";
  const cadence = typeof body.cadence === "string" ? body.cadence : "";
  if (circleId) return { ids: [circleId], force: true, body };
  if (cadence === "weekly" || cadence === "biweekly") return { ids: await circleIdsForCadence(cadence), force: false, body };
  return Response.json({ error: "Send cadence=weekly, cadence=biweekly or a circleId. Manual Circles run from their setup page." }, { status: 400 });
}
