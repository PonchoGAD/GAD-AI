type Bucket = { ts: number; count: number };
const buckets = new Map<string, Bucket>();

/**
 * Simple in-memory rate limiter (per-process). Replace with Redis for multi-instance.
 */
export function rateLimit(key: string, limit = 120, windowMs = 60_000) {
  const now = Date.now();
  const b = buckets.get(key) ?? { ts: now, count: 0 };
  if (now - b.ts > windowMs) {
    b.ts = now;
    b.count = 0;
  }
  b.count++;
  buckets.set(key, b);
  if (b.count > limit) {
    return { allowed: false, retryAfterMs: b.ts + windowMs - now };
  }
  return { allowed: true };
}
