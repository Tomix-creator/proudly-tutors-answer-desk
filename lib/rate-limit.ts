/**
 * Sliding-window rate limiter for auth endpoints (login, signup, reset).
 * Chosen limit: 5 attempts per 60 seconds per (endpoint + IP + email) key.
 */
interface Bucket {
  timestamps: number[];
}

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

const globalForLimiter = globalThis as unknown as {
  __ptRateBuckets?: Map<string, Bucket>;
};

const buckets = (globalForLimiter.__ptRateBuckets ??= new Map<string, Bucket>());

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= MAX_REQUESTS) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}
