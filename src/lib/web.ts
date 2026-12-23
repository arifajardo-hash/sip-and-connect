import { getEnv } from "./env";

/**
 * Web-only pilot identities. Nobody has a Slack ID, so each person gets `web:<uuid>`, with an optional Slack handle
 * after an @ so the organizer knows where to send their hello. Same participants table, no schema change.
 */
export const MAX_INTRO = 500;
const HANDLE = /^[A-Za-z0-9._-]{1,40}$/;

export const isWebId = (id: string) => id.startsWith("web:");
export const newWebId = (handle?: string | null) => `web:${crypto.randomUUID()}${handle ? `@${handle}` : ""}`;
export function webHandle(id: string): string | null {
  const at = id.indexOf("@");
  return isWebId(id) && at > 0 ? id.slice(at + 1) : null;
}

/** "@maya.chen" or "maya.chen" becomes "maya.chen". Empty is fine. Anything odd is rejected (returns undefined). */
export function cleanHandle(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") return undefined;
  const h = raw.trim().replace(/^@/, "");
  if (!h) return null;
  return HANDLE.test(h) ? h : undefined;
}

export function cleanText(raw: unknown, max: number, min = 0): string | null {
  if (typeof raw !== "string") return min === 0 && raw === undefined ? "" : null;
  const t = raw.trim();
  return t.length >= min && t.length <= max ? t : null;
}

export type Announcement = { participantId: string; name: string; handle: string | null; text: string };

const first = (name: string) => name.trim().split(/\s+/)[0] || "there";
const joinNames = (n: string[]) => (n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

/** The hello an organizer pastes to one person: who they got, a bit about them, two starters. Plain text, ready to send. */
export function announcementText(name: string, others: { name: string; intro: string; handle: string | null }[], starters: string[]): string {
  const about = others.map((o) => `• ${o.name}${o.handle ? ` (Slack: @${o.handle})` : ""}: ${o.intro || "No intro yet, so ask them something good."}`).join("\n");
  return [
    `Hi ${first(name)},`,
    `You've been paired with ${joinNames(others.map((o) => o.name))} this round. Here's a bit about them:`,
    about,
    `A couple of things to get you going:\n${starters.map((s) => `• ${s}`).join("\n")}`,
    "Find a time that suits you both.",
  ].join("\n\n");
}

/** The latest round of a Circle as one ready-to-send hello per person. Null when the Circle has no round yet. */
export async function announcementsFor(circleId: string): Promise<{ at: string; people: Announcement[] } | null> {
  const db = getEnv().DB;
  const round = await db.prepare("SELECT id, COALESCE(paired_at, created_at) AS at FROM rounds WHERE circle_id = ? AND status = 'paired' ORDER BY created_at DESC LIMIT 1").bind(circleId).first<{ id: string; at: string }>();
  if (!round) return null;
  const pairs = (await db.prepare("SELECT id, member_a_id AS a, member_b_id AS b, member_c_id AS c FROM pairs WHERE round_id = ?").bind(round.id).all()).results as { id: string; a: string; b: string; c: string | null }[];
  const people = (await db.prepare("SELECT id, slack_user_id, display_name, intro FROM participants WHERE circle_id = ?").bind(circleId).all()).results as { id: string; slack_user_id: string; display_name: string; intro: string }[];
  const byId = new Map(people.map((p) => [p.id, p]));
  const out: Announcement[] = [];
  for (const pr of pairs) {
    const starters = ((await db.prepare("SELECT cs.text AS text FROM pair_starters ps JOIN conversation_starters cs ON cs.id = ps.starter_id WHERE ps.pair_id = ?").bind(pr.id).all()).results as { text: string }[]).map((r) => r.text);
    const group = [pr.a, pr.b, pr.c].filter((x): x is string => !!x).map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => !!p);
    for (const me of group) {
      const others = group.filter((g) => g.id !== me.id).map((g) => ({ name: g.display_name, intro: g.intro, handle: webHandle(g.slack_user_id) }));
      out.push({ participantId: me.id, name: me.display_name, handle: webHandle(me.slack_user_id), text: announcementText(me.display_name, others, starters) });
    }
  }
  return { at: round.at, people: out };
}
