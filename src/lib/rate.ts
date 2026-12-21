import { getEnv } from "./env";

/**
 * A light per-key counter in KV: at most `limit` calls per `windowSec`. KV is eventually consistent,
 * so this slows spam down rather than stopping it exactly. Returns true when the call may go ahead.
 */
export async function allow(key: string, limit: number, windowSec: number): Promise<boolean> {
  const kv = getEnv().KV;
  const k = `rl:${key}`;
  const n = Number((await kv.get(k)) ?? 0);
  if (n >= limit) return false;
  await kv.put(k, String(n + 1), { expirationTtl: Math.max(60, windowSec) });
  return true;
}
