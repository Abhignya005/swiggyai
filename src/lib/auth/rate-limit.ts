interface Bucket {
  timestamps: number[];
}

const globalForRate = globalThis as unknown as {
  __twiggyRateLimitBuckets?: Map<string, Bucket>;
};

const buckets = (globalForRate.__twiggyRateLimitBuckets ??= new Map<string, Bucket>());

function pruneStaleBuckets(cutoff: number) {
  if (buckets.size <= 1000) return;
  for (const [k, b] of buckets.entries()) {
    const active = b.timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      buckets.delete(k);
    } else {
      b.timestamps = active;
    }
  }
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0].trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  pruneStaleBuckets(cutoff);

  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}
