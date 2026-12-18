import { authErrorResponse, requireSession } from "@/lib/auth";
import { participantById, updateParticipant } from "@/lib/db";

const MAX_INTRO = 500;

export async function POST(req: Request) {
  // JSON only: a cross-site form can't send this without a preflight, which adds to SameSite=Lax.
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  try {
    const session = await requireSession();
    const body = (await req.json()) as { participantId?: unknown; intro?: unknown; status?: unknown; optOutNextRound?: unknown };
    if (typeof body.participantId !== "string") return Response.json({ error: "Missing participant" }, { status: 400 });

    // Authorization comes from the verified session, never from the request body.
    const row = await participantById(body.participantId);
    if (!row || row.slack_user_id !== session.slackUserId) return Response.json({ error: "Not yours to change" }, { status: 403 });

    const patch: Parameters<typeof updateParticipant>[1] = {};
    if (body.intro !== undefined) {
      if (typeof body.intro !== "string" || body.intro.length > MAX_INTRO) return Response.json({ error: `Keep it under ${MAX_INTRO} characters` }, { status: 400 });
      patch.intro = body.intro.trim();
    }
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "paused") return Response.json({ error: "Bad status" }, { status: 400 });
      patch.status = body.status;
    }
    if (body.optOutNextRound !== undefined) {
      if (typeof body.optOutNextRound !== "boolean") return Response.json({ error: "Bad value" }, { status: 400 });
      patch.optOutNextRound = body.optOutNextRound;
    }
    await updateParticipant(row.id, patch);
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e);
  }
}
