import "server-only";

interface RateLimitEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __pharmadeskRateLimit?: Map<string, RateLimitEntry>;
};

const store =
  globalForRateLimit.__pharmadeskRateLimit ?? new Map<string, RateLimitEntry>();
globalForRateLimit.__pharmadeskRateLimit = store;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window in-memory rate limiter.
 * Default: 3 requests per IP per hour (3,600,000 ms).
 */
export function checkRateLimit(
  key: string,
  limit = 3,
  windowMs = 60 * 60 * 1000
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;

  const entry = store.get(key);
  const recent = (entry?.timestamps ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= limit) {
    const oldestInWindow = recent[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + windowMs - now) / 1000)
    );
    store.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  store.set(key, { timestamps: recent });

  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(headersList: Headers): string {
  const forwarded = headersList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headersList.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}
