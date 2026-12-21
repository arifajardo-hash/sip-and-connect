import { participantById, updateParticipant } from "@/lib/db";
import { ACTION } from "@/lib/reminders";
import { afterAck, respond, verifySlackSignature } from "@/lib/slack";
import { slackCopy } from "@/lib/copy";

type Payload = { type?: string; user?: { id?: string }; response_url?: string; actions?: { action_id?: string; value?: string }[] };

async function handle(p: Payload) {
  if (p.type !== "block_actions") return;
  const action = p.actions?.[0];
  const userId = p.user?.id;
  if (!action?.action_id || !action.value || !userId || !p.response_url) return;
  // The signature proves Slack sent this and who clicked. A button only works for the person it was sent to.
  const person = await participantById(action.value);
  if (!person || person.slack_user_id !== userId) return;
  let text: string;
  switch (action.action_id) {
    case ACTION.skip: await updateParticipant(person.id, { optOutNextRound: true }); text = slackCopy.skipped; break;
    case ACTION.pause: await updateParticipant(person.id, { status: "paused" }); text = slackCopy.paused; break;
    case ACTION.stay: await updateParticipant(person.id, { optOutNextRound: false }); text = slackCopy.stayedIn; break;
    default: return;
  }
  await respond(p.response_url, text, false, true);
}

export async function POST(req: Request) {
  // Raw body first, verify, then parse the single payload= field. Never req.json().
  const raw = await req.text();
  if (!(await verifySlackSignature(req, raw))) return new Response("Unauthorized", { status: 401 });
  let payload: Payload;
  try { payload = JSON.parse(new URLSearchParams(raw).get("payload") ?? ""); } catch { return new Response("Bad request", { status: 400 }); }
  afterAck(handle(payload).catch(() => {}));
  return new Response(null, { status: 200 }); // ack inside 3 seconds
}
