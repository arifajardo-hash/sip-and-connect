/** Pure matching helpers. No imports, so they are easy to test. */

export type Group = string[]; // 2 people, or 3 when the count is odd

function shuffle<T>(items: T[], rng: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Shuffle, pair greedily, and avoid people each person met recently. Odd counts fold the
 * last person into a trio. Tries several shuffles and keeps the one with the fewest repeat meetings.
 * `recent` maps a person to the people they met in the last K rounds.
 */
export function matchPeople(ids: string[], recent: Record<string, string[]> = {}, rng: () => number = Math.random, tries = 80): Group[] {
  if (ids.length < 2) return [];
  const met = (a: string, b: string) => !!(recent[a]?.includes(b) || recent[b]?.includes(a));
  let best: Group[] = [];
  let bestScore = Infinity;
  for (let t = 0; t < tries && bestScore > 0; t++) {
    const pool = shuffle(ids, rng);
    const extra = pool.length % 2 ? pool.pop() : undefined;
    const groups: Group[] = [];
    while (pool.length >= 2) {
      const a = pool.shift()!;
      let i = pool.findIndex((b) => !met(a, b));
      if (i < 0) i = 0; // everyone left is a repeat: take the first
      groups.push([a, pool.splice(i, 1)[0]!]);
    }
    if (extra !== undefined) {
      let gi = 0, gc = Infinity;
      groups.forEach((g, i) => { const c = g.filter((x) => met(x, extra)).length; if (c < gc) { gc = c; gi = i; } });
      groups[gi]!.push(extra);
    }
    let score = 0;
    for (const g of groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (met(g[i]!, g[j]!)) score++;
    if (score < bestScore) { best = groups; bestScore = score; }
  }
  return best;
}

export type StarterCandidate = { id: string; score: number };

/** Prefer starters not sent lately, then the highest score; ties are random. */
export function pickStarters<T extends StarterCandidate>(candidates: T[], recentlySent: Set<string>, n = 2, rng: () => number = Math.random): T[] {
  return shuffle(candidates, rng)
    .sort((a, b) => Number(recentlySent.has(a.id)) - Number(recentlySent.has(b.id)) || b.score - a.score)
    .slice(0, n);
}
