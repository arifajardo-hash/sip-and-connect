import { authErrorResponse, requireOrganizer } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { runRound } from "@/lib/rounds";
import { postToChannel } from "@/lib/slack";
import { slackEnabled } from "@/lib/mode";
import { slackCopy } from "@/lib/copy";
import type { Circle } from "@/lib/db";

const CADENCES = ["manual", "weekly", "biweekly"];

/**
 * Organizer-only. Change a Circle's cadence or pause it, or make a round now. Who is allowed comes from the
 * verified session and the Circle's organizer list, never from the request. A change that affects people
 * posts a short notice in the Circle's channel, so nothing shifts under them silently.
 */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Expected JSON" }, { status: 415 });
  try {
    const body = (await req.json()) as { circleId?: unknown; cadence?: unknown; status?: unknown; runRound?: unknown };
    if (typeof body.circleId !== "string") return Response.json({ error: "Missing Circle" }, { status: 400 });
    await requireOrganizer(body.circleId);

    if (body.cadence !== undefined && !CADENCES.includes(body.cadence as string)) return Response.json({ error: "Pick manual, weekly or biweekly" }, { status: 400 });
    if (body.status !== undefined && body.status !== "active" && body.status !== "paused") return Response.json({ error: "Bad status" }, { status: 400 });
    if (body.cadence === undefined && body.status === undefined && body.runRound !== true) return Response.json({ error: "Nothing to change" }, { status: 400 });

    const db = getEnv().DB;
    const circle = (await db.prepare("SELECT * FROM circles WHERE id = ?").bind(body.circleId).first<Circle>())!;
    const notices: string[] = [];
    const sets: string[] = [], vals: unknown[] = [];
    if (typeof body.cadence === "string" && body.cadence !== circle.cadence) { sets.push("cadence = ?"); vals.push(body.cadence); notices.push(slackCopy.cadenceChanged(body.cadence)); }
    if (typeof body.status === "string" && body.status !== circle.status) { sets.push("status = ?"); vals.push(body.status); notices.push(slackCopy.circleStatus(body.status)); }
    if (sets.length) await db.prepare(`UPDATE circles SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, circle.id).run();

    // Tell the channel. A failed post (the bot isn't in the channel) doesn't undo the change; we say so.
    let noticed = true;
    if (!slackEnabled()) notices.length = 0; // web-only: nobody to notify in a channel
    for (const n of notices) { try { await postToChannel(circle.slack_channel_id, n); } catch { noticed = false; } }

    const round = body.runRound === true ? await runRound(circle.id, { force: true }) : undefined;
    return Response.json({ ok: true, changed: sets.length > 0, noticed: notices.length ? noticed : null, ...(round ? { round } : {}) });
  } catch (e) {
    return authErrorResponse(e);
  }
}
