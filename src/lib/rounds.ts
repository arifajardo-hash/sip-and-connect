import { getEnv } from "./env";
import { matchPeople, pickStarters } from "./pairing";
import { dm, dmGroup, slackEscape } from "./slack";
import { slackCopy } from "./copy";
import type { Circle, Participant } from "./db";

const K_RECENT_ROUNDS = 2;
const db = () => getEnv().DB;

export type RoundResult =
  | { status: "paired"; circleId: string; circleName: string; roundId: string; pairs: number; people: number; delivered: number; failed: number }
  | { status: "not_enough" | "paused" | "ran_recently" | "missing" | "error"; circleId: string };

export function isOrganizer(circle: Pick<Circle, "organizer_slack_ids">, slackUserId: string): boolean {
  try { return (JSON.parse(circle.organizer_slack_ids) as string[]).includes(slackUserId); } catch { return false; }
}

/** Active Circles on a cadence. Manual Circles never come back from here. */
export async function circleIdsForCadence(cadence: "weekly" | "biweekly"): Promise<string[]> {
  const r = await db().prepare("SELECT id FROM circles WHERE cadence = ? AND status = 'active'").bind(cadence).all();
  return (r.results as { id: string }[]).map((x) => x.id);
}

function placeholders(n: number) { return Array.from({ length: n }, () => "?").join(","); }

const introLine = (p: Participant) => `*${slackEscape(p.display_name)}*\n${p.intro ? `_${slackEscape(p.intro)}_` : slackCopy.noIntro}`;
const starterLines = (texts: string[]) => `*${slackCopy.starterHeading}*\n${texts.map((t) => `• ${slackEscape(t)}`).join("\n")}`;

/** One shared message for the whole pair (or trio). */
function groupMessage(members: Participant[], starters: string[]) {
  return `${slackCopy.matchGroup(members.map((m) => `<@${m.slack_user_id}>`))}\n\n${members.map(introLine).join("\n\n")}\n\n${starterLines(starters)}`;
}

/** Fallback when a group DM can't be opened: each person gets their own message about the others. */
function personalMessage(others: Participant[], starters: string[]) {
  return `${slackCopy.match(others.map((o) => slackEscape(o.display_name)))}\n\n${others.map(introLine).join("\n\n")}\n\n${starterLines(starters)}`;
}

async function deliver(members: Participant[], starters: string[]): Promise<boolean> {
  try {
    await dmGroup(members.map((m) => m.slack_user_id), groupMessage(members, starters));
    return true;
  } catch {
    // Group DMs not allowed or failed: DM each person instead.
    let ok = 0;
    for (const m of members) {
      try { await dm(m.slack_user_id, personalMessage(members.filter((x) => x.id !== m.id), starters)); ok++; } catch { /* counted below */ }
    }
    return ok === members.length;
  }
}

/**
 * Make one round for a Circle: pick who is in, match them, choose starters, write it all in one batch,
 * then send the intros. `force` skips the "ran recently" guard (an organizer asked, or an explicit circleId).
 */
export async function runRound(circleId: string, opts: { force?: boolean } = {}): Promise<RoundResult> {
  const circle = await db().prepare("SELECT * FROM circles WHERE id = ?").bind(circleId).first<Circle>();
  if (!circle) return { status: "missing", circleId };
  if (circle.status !== "active") return { status: "paused", circleId };

  if (!opts.force) {
    const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
    const recent = await db().prepare("SELECT 1 AS x FROM rounds WHERE circle_id = ? AND created_at > ? LIMIT 1").bind(circleId, since).first();
    if (recent) return { status: "ran_recently", circleId };
  }

  const eligible = ((await db().prepare("SELECT * FROM participants WHERE circle_id = ? AND status = 'active' AND opt_out_next_round = 0").bind(circleId).all()).results) as Participant[];
  if (eligible.length < 2) return { status: "not_enough", circleId };
  const byId = new Map(eligible.map((p) => [p.id, p]));

  // Who met whom in the last K rounds, and which starters went out lately.
  const lastRounds = ((await db().prepare("SELECT id FROM rounds WHERE circle_id = ? AND status = 'paired' ORDER BY created_at DESC LIMIT ?").bind(circleId, K_RECENT_ROUNDS).all()).results as { id: string }[]).map((r) => r.id);
  const recent: Record<string, string[]> = {};
  const recentStarters = new Set<string>();
  if (lastRounds.length) {
    const ph = placeholders(lastRounds.length);
    const prs = (await db().prepare(`SELECT member_a_id AS a, member_b_id AS b, member_c_id AS c FROM pairs WHERE round_id IN (${ph})`).bind(...lastRounds).all()).results as { a: string; b: string; c: string | null }[];
    for (const p of prs) {
      const g = [p.a, p.b, p.c].filter((x): x is string => !!x);
      for (const x of g) recent[x] = [...(recent[x] ?? []), ...g.filter((y) => y !== x)];
    }
    const ss = (await db().prepare(`SELECT DISTINCT ps.starter_id AS id FROM pair_starters ps JOIN pairs p ON p.id = ps.pair_id WHERE p.round_id IN (${ph})`).bind(...lastRounds).all()).results as { id: string }[];
    ss.forEach((s) => recentStarters.add(s.id));
  }

  const groups = matchPeople(eligible.map((p) => p.id), recent);

  const candidates = ((await db().prepare("SELECT id, text, score FROM conversation_starters WHERE active = 1 AND (circle_id IS NULL OR circle_id = ?)").bind(circleId).all()).results) as { id: string; text: string; score: number }[];

  const now = new Date().toISOString();
  const roundId = crypto.randomUUID();
  const stmts = [db().prepare("INSERT INTO rounds (id, circle_id, status, created_at, paired_at) VALUES (?, ?, 'paired', ?, ?)").bind(roundId, circleId, now, now)];
  const plan: { members: Participant[]; starters: string[] }[] = [];
  for (const g of groups) {
    const picked = pickStarters(candidates, recentStarters, 2);
    picked.forEach((s) => recentStarters.add(s.id)); // don't hand the same starter to every pair
    const pairId = crypto.randomUUID();
    stmts.push(db().prepare("INSERT INTO pairs (id, round_id, circle_id, member_a_id, member_b_id, member_c_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(pairId, roundId, circleId, g[0], g[1], g[2] ?? null, now));
    for (const s of picked) stmts.push(db().prepare("INSERT INTO pair_starters (pair_id, starter_id) VALUES (?, ?)").bind(pairId, s.id));
    plan.push({ members: g.map((id) => byId.get(id)!), starters: picked.map((s) => s.text) });
  }
  // Skips are one-round only: clear them once the round is made.
  stmts.push(db().prepare("UPDATE participants SET opt_out_next_round = 0 WHERE circle_id = ?").bind(circleId));
  await db().batch(stmts);

  let delivered = 0, failed = 0;
  for (const p of plan) (await deliver(p.members, p.starters)) ? delivered++ : failed++;
  return { status: "paired", circleId, circleName: circle.name, roundId, pairs: groups.length, people: eligible.length, delivered, failed };
}
