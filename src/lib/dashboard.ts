import { getEnv } from "./env";
import { isOrganizer } from "./rounds";
import type { Circle } from "./db";
import { peopleWithPhotos } from "./profile";

const db = () => getEnv().DB;

/** Circles this person organizes. The exact check is the same one the guards use. */
export async function organizedCircles(slackUserId: string): Promise<Circle[]> {
  const rows = (await db().prepare("SELECT * FROM circles WHERE organizer_slack_ids LIKE ? ORDER BY created_at").bind(`%"${slackUserId.replace(/[%_"]/g, "")}"%`).all()).results as Circle[];
  return rows.filter((c) => isOrganizer(c, slackUserId));
}

export type CircleReport = {
  circle: Circle;
  people: { name: string; slackId: string; photo: boolean; status: string; skipping: boolean }[];
  latest: { at: string; groups: { names: string[]; status: string; rating: number | null }[] } | null;
  history: { at: string; groups: number; connected: number; avgRating: number | null }[];
  feedback: { kind: string; text: string; at: string; from: string }[];
};

/** The Circle with this id, only if this person organizes it. */
export async function organizedCircle(slackUserId: string, circleId: string): Promise<Circle | null> {
  const c = await db().prepare("SELECT * FROM circles WHERE id = ?").bind(circleId).first<Circle>();
  return c && isOrganizer(c, slackUserId) ? c : null;
}

/** Read-only report for one Circle: members, the latest pairings, round history, and feedback from its members. */
export async function reportFor(circle: Circle): Promise<CircleReport> {
  const people = (await db().prepare("SELECT id, slack_user_id, display_name, status, opt_out_next_round FROM participants WHERE circle_id = ? ORDER BY display_name").bind(circle.id).all()).results as
    { id: string; slack_user_id: string; display_name: string; status: string; opt_out_next_round: number }[];
  const name = new Map(people.map((p) => [p.id, p.display_name]));

  const rounds = (await db().prepare("SELECT id, created_at FROM rounds WHERE circle_id = ? AND status = 'paired' ORDER BY created_at DESC LIMIT 12").bind(circle.id).all()).results as { id: string; created_at: string }[];
  const pairs = rounds.length
    ? ((await db().prepare(`SELECT round_id, status, value_rating, member_a_id a, member_b_id b, member_c_id c FROM pairs WHERE round_id IN (${rounds.map(() => "?").join(",")})`).bind(...rounds.map((r) => r.id)).all()).results as
        { round_id: string; status: string; value_rating: number | null; a: string; b: string; c: string | null }[])
    : [];

  const history = rounds.map((r) => {
    const ps = pairs.filter((p) => p.round_id === r.id);
    const rated = ps.filter((p) => p.value_rating);
    return { at: r.created_at, groups: ps.length, connected: ps.filter((p) => p.status === "connected").length, avgRating: rated.length ? Math.round((rated.reduce((n, p) => n + (p.value_rating ?? 0), 0) / rated.length) * 10) / 10 : null };
  });
  const latestRound = rounds[0];
  const latest = latestRound ? {
    at: latestRound.created_at,
    groups: pairs.filter((p) => p.round_id === latestRound.id).map((p) => ({ names: [p.a, p.b, p.c].filter((x): x is string => !!x).map((x) => name.get(x) ?? "Someone"), status: p.status, rating: p.value_rating })),
  } : null;

  // The feedback table has no Circle column, so a Circle's organizers see what its own members sent.
  const ids = people.map((p) => p.slack_user_id);
  const feedback = ids.length
    ? ((await db().prepare(`SELECT kind, text, created_at, from_slack_id FROM feedback WHERE from_slack_id IN (${ids.map(() => "?").join(",")}) ORDER BY created_at DESC LIMIT 20`).bind(...ids).all()).results as { kind: string; text: string; created_at: string; from_slack_id: string }[])
        .map((f) => ({ kind: f.kind, text: f.text, at: f.created_at, from: people.find((p) => p.slack_user_id === f.from_slack_id)?.display_name ?? "A member" }))
    : [];

  const photos = await peopleWithPhotos(ids);
  return { circle, people: people.map((p) => ({ name: p.display_name, slackId: p.slack_user_id, photo: photos.has(p.slack_user_id), status: p.status, skipping: !!p.opt_out_next_round })), latest, history, feedback };
}

/** Active and paused head counts for a set of Circles, for the list of Circles you run. */
export async function peopleCounts(circleIds: string[]): Promise<Map<string, { active: number; paused: number }>> {
  const out = new Map<string, { active: number; paused: number }>();
  if (!circleIds.length) return out;
  const rows = (await db().prepare(`SELECT circle_id, status, count(*) AS n FROM participants WHERE circle_id IN (${circleIds.map(() => "?").join(",")}) GROUP BY circle_id, status`).bind(...circleIds).all()).results as { circle_id: string; status: string; n: number }[];
  for (const r of rows) {
    const cur = out.get(r.circle_id) ?? { active: 0, paused: 0 };
    if (r.status === "active") cur.active = r.n; else cur.paused += r.n;
    out.set(r.circle_id, cur);
  }
  return out;
}
