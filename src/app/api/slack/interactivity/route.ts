import { slackEnabled, slackOff } from "@/lib/mode";
import { participantById, updateParticipant } from "@/lib/db";
import { FB, feedbackMessage, pairForMember, receivedStarter, setConnected, setRating, voteStarter } from "@/lib/feedback";
import { ACTION } from "@/lib/reminders";
import { afterAck, respond, verifySlackSignature } from "@/lib/slack";
import { slackCopy } from "@/lib/copy";

type Payload = { type?: string; user?: { id?: string }; response_url?: string; actions?: { action_id?: string; value?: string }[] };

/** Reminder buttons: the value is a participant id, and only that person's click counts. */
async function reminderAction(actionId: string, value: string, userId: string, url: string) {
  const person = await participantById(value);
  if (!person || person.slack_user_id !== userId) return;
  let text: string;
  switch (actionId) {
    case ACTION.skip: await updateParticipant(person.id, { optOutNextRound: true }); text = slackCopy.skipped; break;
    case ACTION.pause: await updateParticipant(person.id, { status: "paused" }); text = slackCopy.paused; break;
    case ACTION.stay: await updateParticipant(person.id, { optOutNextRound: false }); text = slackCopy.stayedIn; break;
    default: return;
  }
  await respond(url, text, false, true);
}

/** Feedback buttons: the user must be a member of that pair. The message is rebuilt from the database. */
async function feedbackAction(actionId: string, value: string, userId: string, url: string) {
  const [pairId, starterId] = value.split("|");
  if (!pairId || !(await pairForMember(pairId, userId))) return;
  if (actionId === FB.connected) await setConnected(pairId, true);
  else if (actionId === FB.notYet) await setConnected(pairId, false);
  else if (actionId.startsWith(`${FB.rate}_`)) await setRating(pairId, Number(actionId.slice(FB.rate.length + 1)));
  else if (actionId === FB.up || actionId === FB.down) {
    // Only starters that were actually sent with this pair can be voted on.
    if (!starterId || !(await receivedStarter(userId, starterId))) return;
    await voteStarter(starterId, userId, actionId === FB.up ? 1 : -1);
  } else return;
  const m = await feedbackMessage(pairId, userId);
  if (m) await respond(url, m.text, false, true, m.blocks);
}

async function handle(p: Payload) {
  if (p.type !== "block_actions") return;
  const action = p.actions?.[0];
  const userId = p.user?.id;
  if (!action?.action_id || !action.value || !userId || !p.response_url) return;
  // The signature proves Slack sent this and who clicked. A button only works for the person it was sent to.
  if (Object.values(ACTION).includes(action.action_id as never)) return reminderAction(action.action_id, action.value, userId, p.response_url);
  if (action.action_id.startsWith("fb_") || action.action_id.startsWith("vote_")) return feedbackAction(action.action_id, action.value, userId, p.response_url);
}

export async function POST(req: Request) {
  if (!slackEnabled()) return slackOff();
  // Raw body first, verify, then parse the single payload= field. Never req.json().
  const raw = await req.text();
  if (!(await verifySlackSignature(req, raw))) return new Response("Unauthorized", { status: 401 });
  let payload: Payload;
  try { payload = JSON.parse(new URLSearchParams(raw).get("payload") ?? ""); } catch { return new Response("Bad request", { status: 400 }); }
  afterAck(handle(payload).catch(() => {}));
  return new Response(null, { status: 200 }); // ack inside 3 seconds
}
