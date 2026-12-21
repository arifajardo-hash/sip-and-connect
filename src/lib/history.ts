import { getEnv } from "./env";

export type HistoryRound = {
  pairId: string; circleName: string; at: string; status: string; rating: number | null;
  partners: string[]; starters: { id: string; text: string; mine: number }[];
};

/** Only the viewer's own rounds: pairs where they are a member. Read-only. */
export async function historyFor(slackUserId: string): Promise<HistoryRound[]> {
  const db = getEnv().DB;
  const mine = ((await db.prepare("SELECT id FROM participants WHERE slack_user_id = ?").bind(slackUserId).all()).results as { id: string }[]).map((p) => p.id);
  if (!mine.length) return [];
  const ph = mine.map(() => "?").join(",");
  const pairs = (await db.prepare(
    `SELECT pr.id, pr.status, pr.value_rating, pr.created_at, c.name AS circle_name, pr.member_a_id AS a, pr.member_b_id AS b, pr.member_c_id AS c
       FROM pairs pr JOIN circles c ON c.id = pr.circle_id
      WHERE pr.member_a_id IN (${ph}) OR pr.member_b_id IN (${ph}) OR pr.member_c_id IN (${ph})
      ORDER BY pr.created_at DESC LIMIT 30`).bind(...mine, ...mine, ...mine).all()).results as
    { id: string; status: string; value_rating: number | null; created_at: string; circle_name: string; a: string; b: string; c: string | null }[];
  if (!pairs.length) return [];

  const others = [...new Set(pairs.flatMap((p) => [p.a, p.b, p.c]).filter((x): x is string => !!x && !mine.includes(x)))];
  const names = new Map<string, string>();
  if (others.length) {
    const rows = (await db.prepare(`SELECT id, display_name FROM participants WHERE id IN (${others.map(() => "?").join(",")})`).bind(...others).all()).results as { id: string; display_name: string }[];
    rows.forEach((r) => names.set(r.id, r.display_name));
  }
  const pairIds = pairs.map((p) => p.id);
  const sts = (await db.prepare(`SELECT ps.pair_id, s.id, s.text FROM pair_starters ps JOIN conversation_starters s ON s.id = ps.starter_id WHERE ps.pair_id IN (${pairIds.map(() => "?").join(",")}) ORDER BY s.id`).bind(...pairIds).all()).results as { pair_id: string; id: string; text: string }[];
  const votes = new Map(((await db.prepare("SELECT starter_id, value FROM starter_votes WHERE slack_user_id = ?").bind(slackUserId).all()).results as { starter_id: string; value: number }[]).map((v) => [v.starter_id, v.value]));

  return pairs.map((p) => ({
    pairId: p.id, circleName: p.circle_name, at: p.created_at, status: p.status, rating: p.value_rating,
    partners: [p.a, p.b, p.c].filter((x): x is string => !!x && !mine.includes(x)).map((x) => names.get(x) ?? "Someone"),
    starters: sts.filter((s) => s.pair_id === p.id).map((s) => ({ id: s.id, text: s.text, mine: votes.get(s.id) ?? 0 })),
  }));
}
