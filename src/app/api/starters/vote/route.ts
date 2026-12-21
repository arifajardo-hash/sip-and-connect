import { authErrorResponse, requireSession } from "@/lib/auth";
import { receivedStarter, voteStarter } from "@/lib/feedback";

export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  try {
    const session = await requireSession();
    const body = (await req.json()) as { starterId?: unknown; value?: unknown };
    if (typeof body.starterId !== "string" || (body.value !== 1 && body.value !== -1)) return Response.json({ error: "Bad vote" }, { status: 400 });
    // You can only vote on a starter that was sent to you.
    if (!(await receivedStarter(session.slackUserId, body.starterId))) return Response.json({ error: "Not yours to vote on" }, { status: 403 });
    await voteStarter(body.starterId, session.slackUserId, body.value);
    return Response.json({ ok: true, mine: body.value });
  } catch (e) {
    return authErrorResponse(e);
  }
}
