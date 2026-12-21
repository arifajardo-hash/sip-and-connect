import { getEnv } from "./env";
import { dm, slackEscape } from "./slack";
import { slackCopy } from "./copy";

/** Button action ids. Values: pair id, or "pairId|starterId" for starter votes. */
export const FB = { connected: "fb_connected", notYet: "fb_not_yet", rate: "fb_rate", up: "vote_up", down: "vote_down" } as const;

const db = () => getEnv().DB;

type Member = { id: string; slack_user_id: string; display_name: string };
type PairRow = { id: string; status: string; value_rating: number | null; circle_id: string };

/** The pair, if this Slack user is one of its members. Authorization for every feedback action. */
export async function pairForMember(pairId: string, slackUserId: string): Promise<{ pair: PairRow; members: Member[] } | null> {
  const pair = await db().prepare("SELECT id, status, value_rating, circle_id, member_a_id, member_b_id, member_c_id FROM pairs WHERE id = ?").bind(pairId).first<PairRow & { member_a_id: string; member_b_id: string; member_c_id: string | null }>();
  if (!pair) return null;
  const ids = [pair.member_a_id, pair.member_b_id, pair.member_c_id].filter((x): x is string => !!x);
  const members = (await db().prepare(`SELECT id, slack_user_id, display_name FROM participants WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results as Member[];
  if (!members.some((m) => m.slack_user_id === slackUserId)) return null;
  return { pair, members };
}

/** Did you connect? Per-pair status: the latest answer wins. */
export async function setConnected(pairId: string, connected: boolean) {
  await db().prepare("UPDATE pairs SET status = ? WHERE id = ?").bind(connected ? "connected" : "not_yet", pairId).run();
}

export async function setRating(pairId: string, rating: number) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return;
  await db().prepare("UPDATE pairs SET value_rating = ? WHERE id = ?").bind(rating, pairId).run();
}

/** Did this person receive this starter through a pair of theirs? */
export async function receivedStarter(slackUserId: string, starterId: string): Promise<boolean> {
  const r = await db().prepare(
    `SELECT 1 AS x FROM pair_starters ps
       JOIN pairs p ON p.id = ps.pair_id
       JOIN participants pt ON pt.id IN (p.member_a_id, p.member_b_id, p.member_c_id)
      WHERE ps.starter_id = ? AND pt.slack_user_id = ? LIMIT 1`).bind(starterId, slackUserId).first();
  return !!r;
}

/** One vote per person per starter (upsert), then recompute the starter's score from all votes. */
export async function voteStarter(starterId: string, slackUserId: string, value: 1 | -1) {
  await db().batch([
    db().prepare("INSERT INTO starter_votes (starter_id, slack_user_id, value) VALUES (?, ?, ?) ON CONFLICT(starter_id, slack_user_id) DO UPDATE SET value = excluded.value").bind(starterId, slackUserId, value),
    db().prepare("UPDATE conversation_starters SET score = (SELECT COALESCE(SUM(value), 0) FROM starter_votes WHERE starter_id = ?1) WHERE id = ?1").bind(starterId),
  ]);
}

/**
 * The feedback message for one person, rebuilt from the database each time, so a click can swap
 * answered rows for a short thank-you and leave the rest usable. It asks about the experience, never the partner.
 */
export async function feedbackMessage(pairId: string, viewerSlackId: string) {
  const found = await pairForMember(pairId, viewerSlackId);
  if (!found) return null;
  const { pair, members } = found;
  const partners = members.filter((m) => m.slack_user_id !== viewerSlackId).map((m) => slackEscape(m.display_name));
  const starters = (await db().prepare("SELECT s.id, s.text FROM pair_starters ps JOIN conversation_starters s ON s.id = ps.starter_id WHERE ps.pair_id = ? ORDER BY s.id").bind(pairId).all()).results as { id: string; text: string }[];
  const votes = new Map(((await db().prepare("SELECT starter_id, value FROM starter_votes WHERE slack_user_id = ?").bind(viewerSlackId).all()).results as { starter_id: string; value: number }[]).map((v) => [v.starter_id, v.value]));

  const btn = (action_id: string, label: string, value: string) => ({ type: "button", action_id, value, text: { type: "plain_text", text: label } });
  const sec = (text: string) => ({ type: "section", text: { type: "mrkdwn", text } });
  const ctx = (text: string) => ({ type: "context", elements: [{ type: "mrkdwn", text }] });

  const askText = slackCopy.feedback(partners.length > 1 ? `${partners.slice(0, -1).join(", ")} and ${partners[partners.length - 1]}` : (partners[0] ?? "your match"));
  const blocks: unknown[] = [sec(askText)];
  blocks.push(pair.status === "sent"
    ? { type: "actions", elements: [btn(FB.connected, slackCopy.feedbackButtons.connected, pairId), btn(FB.notYet, slackCopy.feedbackButtons.notYet, pairId)] }
    : ctx(pair.status === "connected" ? slackCopy.feedbackNoted.connected : slackCopy.feedbackNoted.not_yet));

  blocks.push(sec(slackCopy.value));
  blocks.push(pair.value_rating
    ? ctx(slackCopy.rated(pair.value_rating))
    : { type: "actions", elements: [1, 2, 3, 4, 5].map((n) => btn(`${FB.rate}_${n}`, String(n), pairId)) });

  if (starters.length) {
    blocks.push(sec(`*${slackCopy.starterVote}*`));
    for (const s of starters) {
      blocks.push(sec(`• ${slackEscape(s.text)}`));
      const v = votes.get(s.id);
      blocks.push(v
        ? ctx(v > 0 ? slackCopy.voted.up : slackCopy.voted.down)
        : { type: "actions", elements: [btn(FB.up, slackCopy.voteButtons.up, `${pairId}|${s.id}`), btn(FB.down, slackCopy.voteButtons.down, `${pairId}|${s.id}`)] });
    }
  }
  return { text: askText, blocks };
}

export type FeedbackResult =
  | { status: "asked"; circleId: string; pairs: number; sent: number; failed: number }
  | { status: "nothing_due" | "missing" | "error"; circleId: string };

/**
 * After a round: DM each member of the Circle's latest round once. Each pair is claimed first
 * (feedback_sent_at), so a second call, or a double-fired workflow, asks nobody twice.
 */
export async function askForFeedback(circleId: string): Promise<FeedbackResult> {
  const circle = await db().prepare("SELECT id FROM circles WHERE id = ?").bind(circleId).first();
  if (!circle) return { status: "missing", circleId };
  const round = await db().prepare("SELECT id FROM rounds WHERE circle_id = ? AND status = 'paired' ORDER BY created_at DESC LIMIT 1").bind(circleId).first<{ id: string }>();
  if (!round) return { status: "nothing_due", circleId };
  const due = (await db().prepare("SELECT id FROM pairs WHERE round_id = ? AND feedback_sent_at IS NULL").bind(round.id).all()).results as { id: string }[];
  let pairs = 0, sent = 0, failed = 0;
  for (const p of due) {
    const claim = await db().prepare("UPDATE pairs SET feedback_sent_at = ? WHERE id = ? AND feedback_sent_at IS NULL").bind(new Date().toISOString(), p.id).run();
    if (!claim.meta.changes) continue;
    pairs++;
    const ids = (await db().prepare("SELECT member_a_id AS a, member_b_id AS b, member_c_id AS c FROM pairs WHERE id = ?").bind(p.id).first<{ a: string; b: string; c: string | null }>());
    const memberIds = [ids?.a, ids?.b, ids?.c].filter((x): x is string => !!x);
    const people = (await db().prepare(`SELECT slack_user_id FROM participants WHERE id IN (${memberIds.map(() => "?").join(",")})`).bind(...memberIds).all()).results as { slack_user_id: string }[];
    for (const person of people) {
      try {
        const m = await feedbackMessage(p.id, person.slack_user_id);
        if (!m) { failed++; continue; }
        await dm(person.slack_user_id, m.text, m.blocks);
        sent++;
      } catch { failed++; }
    }
  }
  return pairs ? { status: "asked", circleId, pairs, sent, failed } : { status: "nothing_due", circleId };
}
