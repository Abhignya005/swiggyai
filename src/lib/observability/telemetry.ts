import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";

export interface TelemetryEntry {
  trace_id?: string;
  user_id?: string | null;
  surface: string;
  route_or_tool: string;
  provider?: string | null;
  model?: string | null;
  input_tokens?: number;
  output_tokens?: number;
  cached_tokens?: number;
  estimated_cost_usd?: number;
  planner_latency_ms?: number;
  retrieval_latency_ms?: number;
  tool_latency_ms?: number;
  e2e_latency_ms?: number;
  fallback_used?: boolean;
  cache_hit?: boolean;
  security_decision?: string;
  error_category?: string | null;
}

export async function recordRequestTrace(entry: TelemetryEntry): Promise<string> {
  const traceId = entry.trace_id || `trc_${crypto.randomUUID().slice(0, 10)}`;
  try {
    const db = await ensureDatabaseReady();
    await db.run(
      `INSERT INTO request_traces (
        id, trace_id, user_id, surface, route_or_tool, provider, model,
        input_tokens, output_tokens, cached_tokens, estimated_cost_usd,
        planner_latency_ms, retrieval_latency_ms, tool_latency_ms, e2e_latency_ms,
        fallback_used, cache_hit, security_decision, error_category, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `rt_${crypto.randomUUID().slice(0, 12)}`,
        traceId,
        entry.user_id ?? null,
        entry.surface,
        entry.route_or_tool,
        entry.provider ?? null,
        entry.model ?? null,
        entry.input_tokens ?? 0,
        entry.output_tokens ?? 0,
        entry.cached_tokens ?? 0,
        entry.estimated_cost_usd ?? 0,
        entry.planner_latency_ms ?? 0,
        entry.retrieval_latency_ms ?? 0,
        entry.tool_latency_ms ?? 0,
        entry.e2e_latency_ms ?? 0,
        entry.fallback_used ? 1 : 0,
        entry.cache_hit ? 1 : 0,
        entry.security_decision || "ALLOW",
        entry.error_category ?? null,
        new Date().toISOString(),
      ]
    );
  } catch {
    // Observability must never interrupt user requests
  }
  return traceId;
}

export async function getObservabilityDashboard() {
  const db = await ensureDatabaseReady();
  const agg = await db.get<{
    total_requests: number;
    total_cost: number;
    avg_e2e: number;
    fallbacks: number;
    cache_hits: number;
    errors: number;
  }>(
    `SELECT
       COUNT(*) AS total_requests,
       COALESCE(SUM(estimated_cost_usd), 0) AS total_cost,
       COALESCE(AVG(e2e_latency_ms), 0) AS avg_e2e,
       SUM(fallback_used) AS fallbacks,
       SUM(cache_hit) AS cache_hits,
       SUM(CASE WHEN error_category IS NOT NULL THEN 1 ELSE 0 END) AS errors
     FROM request_traces`
  );
  const byProvider = await db.all<{ provider: string; calls: number; cost: number }>(
    `SELECT COALESCE(provider, 'deterministic') AS provider, COUNT(*) AS calls, COALESCE(SUM(estimated_cost_usd), 0) AS cost
     FROM request_traces GROUP BY COALESCE(provider, 'deterministic') ORDER BY calls DESC`
  );
  const recent = await db.all<Record<string, unknown>>(
    `SELECT trace_id, surface, route_or_tool, provider, model, estimated_cost_usd, e2e_latency_ms, fallback_used, security_decision, error_category, created_at
     FROM request_traces ORDER BY created_at DESC LIMIT 40`
  );
  return {
    totals: {
      total_requests: Number(agg?.total_requests ?? 0),
      total_cost_usd: Number(Number(agg?.total_cost ?? 0).toFixed(6)),
      avg_e2e_latency_ms: Math.round(Number(agg?.avg_e2e ?? 0)),
      fallbacks: Number(agg?.fallbacks ?? 0),
      cache_hits: Number(agg?.cache_hits ?? 0),
      errors: Number(agg?.errors ?? 0),
    },
    by_provider: byProvider.map((r) => ({
      provider: r.provider,
      calls: Number(r.calls),
      cost_usd: Number(Number(r.cost).toFixed(6)),
    })),
    recent_traces: recent,
  };
}

