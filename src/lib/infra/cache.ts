import { ensureDatabaseReady } from "../db";

/**
 * Distributed-ready Cache & Rate-Limit Adapter.
 * - Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.
 * - Falls back cleanly to Postgres/SQLite-safe in-memory bounded cache (and cache_entries table
 *   for catalog invalidation across serverless instances).
 * - NEVER cache private user data under shared public keys!
 */
interface MemoryCacheEntry {
  value: string;
  expiresAtMs: number;
}

const globalForCache = globalThis as unknown as {
  __twiggyPublicCache?: Map<string, MemoryCacheEntry>;
  __twiggyCatalogVersion?: number;
};

const memCache = (globalForCache.__twiggyPublicCache ??= new Map<string, MemoryCacheEntry>());

function hasUpstash(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

async function upstashCommand(args: Array<string | number>): Promise<unknown> {
  const url = process.env.UPSTASH_REDIS_REST_URL!.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!.trim();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

export function getCacheProvider(): "upstash-redis" | "postgres-memory-fallback" {
  return hasUpstash() ? "upstash-redis" : "postgres-memory-fallback";
}

export async function getPublicCatalogVersion(): Promise<number> {
  try {
    const db = await ensureDatabaseReady();
    const row = await db.get<{ value: string }>(
      `SELECT value FROM runtime_settings WHERE key = 'catalog_version'`
    );
    const ver = Number(row?.value ?? 1);
    globalForCache.__twiggyCatalogVersion = Number.isFinite(ver) ? ver : 1;
    return globalForCache.__twiggyCatalogVersion;
  } catch {
    return globalForCache.__twiggyCatalogVersion ?? 1;
  }
}

export async function bumpPublicCatalogVersion(): Promise<number> {
  const next = (await getPublicCatalogVersion()) + 1;
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO runtime_settings (key, value, updated_at)
     VALUES ('catalog_version', ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [String(next), now]
  );
  globalForCache.__twiggyCatalogVersion = next;
  memCache.clear();
  return next;
}

export async function getCachedJson<T>(publicKey: string): Promise<{ hit: boolean; value: T | null }> {
  // Defense-in-depth: block accidentally caching private user keys
  if (publicKey.startsWith("private:") || publicKey.includes("bearer")) {
    throw new Error("Refusing to cache private/sensitive key in shared public cache.");
  }

  if (hasUpstash()) {
    try {
      const raw = await upstashCommand(["GET", publicKey]);
      if (typeof raw === "string") {
        return { hit: true, value: JSON.parse(raw) as T };
      }
      return { hit: false, value: null };
    } catch {
      // Fall through to memory cache
    }
  }

  const entry = memCache.get(publicKey);
  if (entry && entry.expiresAtMs > Date.now()) {
    return { hit: true, value: JSON.parse(entry.value) as T };
  }
  if (entry) memCache.delete(publicKey);
  return { hit: false, value: null };
}

export async function setCachedJson(
  publicKey: string,
  value: unknown,
  ttlSeconds = 60
): Promise<void> {
  if (publicKey.startsWith("private:") || publicKey.includes("bearer")) {
    throw new Error("Refusing to cache private/sensitive key in shared public cache.");
  }
  const serialized = JSON.stringify(value);

  if (hasUpstash()) {
    try {
      await upstashCommand(["SET", publicKey, serialized, "EX", Math.max(5, Math.floor(ttlSeconds))]);
      return;
    } catch {
      // Fall through to memory cache
    }
  }

  if (memCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of memCache.entries()) {
      if (v.expiresAtMs <= now) memCache.delete(k);
    }
  }
  memCache.set(publicKey, {
    value: serialized,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  });
}

export async function checkDistributedRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number; backend: string }> {
  if (hasUpstash()) {
    try {
      const count = Number(await upstashCommand(["INCR", `rl:${key}`]));
      if (count === 1) {
        await upstashCommand(["EXPIRE", `rl:${key}`, windowSeconds]);
      }
      if (count > limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: windowSeconds,
          backend: "upstash-redis",
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: 0,
        backend: "upstash-redis",
      };
    } catch {
      // Fall back to local sliding-window limiter
    }
  }

  const { checkRateLimit } = await import("../auth/rate-limit");
  const local = checkRateLimit(key, limit, windowSeconds * 1000);
  return { ...local, backend: "memory-fallback" };
}

