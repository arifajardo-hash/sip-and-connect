import { authErrorResponse, requireSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { allow } from "@/lib/rate";
import { ui } from "@/lib/copy";

const MAX = 2000;

export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  try {
    const session = await requireSession();
    const body = (await req.json()) as { kind?: unknown; text?: unknown };
    if (body.kind !== "product_idea" && body.kind !== "bug") return Response.json({ error: "Pick idea or bug" }, { status: 400 });
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return Response.json({ error: ui.errors.noText }, { status: 400 });
    if (text.length > MAX) return Response.json({ error: `Keep it under ${MAX} characters` }, { status: 400 });
    if (!(await allow(`feedback:${session.slackUserId}`, 10, 3600))) return Response.json({ error: ui.errors.tooMany }, { status: 429 });
    // from_slack_id always comes from the verified session, never the request.
    await getEnv().DB.prepare("INSERT INTO feedback (id, from_slack_id, kind, text, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), session.slackUserId, body.kind, text, new Date().toISOString()).run();
    return Response.json({ ok: true }, { status: 201 });
  } catch (e) {
    return authErrorResponse(e);
  }
}
