import type { KvStore } from "@/lib/server/kv";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

/** Fixed-window counter on the durable KV store (shared across instances). */
export async function fixedWindowLimit(
  kv: KvStore,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const count = await kv.incrWithTtl(`rl:${key}`, windowSeconds);
  return { allowed: count <= limit, count, limit, retryAfterSeconds: windowSeconds };
}

/**
 * Rate-limit policies (per wallet AND per IP for uploads). Upload limits are
 * shared by profile and post uploads; a 4-image post uses 5 uploads, so 60/h
 * allows ~12 such posts per hour per wallet.
 */
export const RATE_LIMITS = {
  nonce: { limit: 20, windowSeconds: 60 },
  verify: { limit: 10, windowSeconds: 60 },
  uploadPerWallet: { limit: 60, windowSeconds: 60 * 60 },
  uploadPerIp: { limit: 120, windowSeconds: 60 * 60 },
} as const;

/** Applies several limits; all counters are incremented, first failure wins. */
export async function checkLimits(
  kv: KvStore,
  checks: Array<{ key: string; limit: number; windowSeconds: number }>
): Promise<RateLimitResult | null> {
  let blocked: RateLimitResult | null = null;
  for (const check of checks) {
    const result = await fixedWindowLimit(kv, check.key, check.limit, check.windowSeconds);
    if (!result.allowed && !blocked) blocked = result;
  }
  return blocked;
}
