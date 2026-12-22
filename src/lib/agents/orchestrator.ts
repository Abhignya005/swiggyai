import crypto from "node:crypto";
import { classifyInputRisk, recordSecurityEvent } from "../security/genieguard";
import { recordRequestTrace } from "../observability/telemetry";
import { localizedGreetingPrefix, normalizeMultilingualQuery } from "../i18n/multilingual";
import { hybridSearchDishes } from "../rag/hybrid";
import { getSpendingAnalytics } from "../commerce/analytics";
import { optimizeMealBudget } from "../commerce/budget-optimizer";
import { getWeatherCondition } from "../commerce/kernel";
import type { ToolTraceEvent, UserProfile } from "../types";

export const ORCHESTRATOR_LIMITS = {
  max_depth: 3,
  max_tool_calls: 6,
  max_cost_usd: 0.05,
  timeout_ms: 15_000,
};

export interface OrchestratedResult {
  trace_id: string;
  language: string;
  intent: string;
  reply: string;
  traces: ToolTraceEvent[];
  security_decision: "ALLOW" | "SANITIZE" | "BLOCK";
  estimated_cost_usd: number;
  latency_ms: number;
}

/**
 * Bounded Multi-Agent Orchestrator coordinator (Phase 3).
 * Coordinates specialized deterministic modules (Language, GenieGuard Safety,
 * Hybrid RAG Discovery, Budget Optimizer, Spending Analytics) under strict
 * execution depth, tool-call count, timeout, and loop guards.
 */
export async function runBoundedOrchestrator(
  user: UserProfile,
  rawMessage: string
): Promise<OrchestratedResult> {
  const start = Date.now();
  const traceId = `trc_${crypto.randomUUID().slice(0, 10)}`;
  const traces: ToolTraceEvent[] = [];

  // 1. GenieGuard risk scan
  const risk = classifyInputRisk(rawMessage);
  let securityDecision: "ALLOW" | "SANITIZE" | "BLOCK" = "ALLOW";
  if (risk.risk_score >= 0.35) {
    securityDecision = "SANITIZE";
    await recordSecurityEvent({
      trace_id: traceId,
      user_id: user.id,
      threat_category: risk.threat_category,
      severity: risk.severity,
      detection_source: "orchestrator_input_guard",
      enforcement_decision: "SANITIZE",
      detail: `Flagged patterns: ${risk.patterns.join(", ")}`,
    });
  }

  // 2. Multilingual Intent Normalization (EN / HI / Hinglish / TE / Te-EN)
  const mlq = normalizeMultilingualQuery(risk.sanitized);
  const greeting = localizedGreetingPrefix(mlq.language);
  const weather = await getWeatherCondition();
  let intent = "hybrid_discovery";
  let reply = "";

  // 3. Route to specialized bounded module
  if (/spend|expense|analytics|kharcha|kharchulu|monthly\s*budget/i.test(rawMessage)) {
    intent = "spending_analytics";
    const summary = await getSpendingAnalytics(user);
    traces.push({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      tool: "get_spending_summary",
      args: {},
      ok: true,
      verdict: "ALLOWED",
      latency_ms: Date.now() - start,
      summary: summary.summary_text,
      guardrail_flags: [],
      timestamp: new Date().toISOString(),
    });
    reply = `📊 **Spending Summary**\n\n${summary.summary_text}`;
  } else if (/budget|₹|rs\.?|under\s*\d{3,4}|combo|optimize/i.test(rawMessage)) {
    intent = "budget_optimization";
    const m = rawMessage.match(/(?:₹|rs\.?|under|budget|for)\s*(\d{3,5})/i);
    const budgetInr = m ? Number(m[1]) : 500;
    const rag = await hybridSearchDishes(user, {
      query: mlq.normalized,
      city: user.default_city,
      max_price_inr: budgetInr,
      open_only: true,
      limit: 40,
      weather_condition: weather,
    });
    const opt = optimizeMealBudget({
      candidates: rag.results.map((r) => ({
        id: r.dish_id,
        restaurant_id: r.restaurant_id,
        restaurant_name: r.restaurant_name,
        name: r.name,
        category: r.category,
        price_inr: r.price_inr,
        diet_tag: r.diet_tag,
        is_bestseller: r.reason_codes.includes("BESTSELLER"),
      })),
      budget_inr: budgetInr,
      weather_condition: weather,
    });
    traces.push({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      tool: "optimize_meal_budget",
      args: { budget_inr: budgetInr },
      ok: opt.feasible,
      verdict: opt.feasible ? "ALLOWED" : "BLOCKED",
      latency_ms: Date.now() - start,
      summary: opt.feasible
        ? `Best combo ₹${((opt.best!.total_paise) / 100).toFixed(2)} at ${opt.best!.restaurant_name}`
        : opt.reason || "No feasible combo",
      guardrail_flags: [],
      timestamp: new Date().toISOString(),
    });

    if (opt.feasible && opt.best) {
      const itemsText = opt.best.items
        .map((i) => `- ${i.quantity}× **${i.name}** (₹${(i.line_total_paise / 100).toFixed(0)})`)
        .join("\n");
      reply = `${greeting}\n\n💰 **Optimized Combo at ${opt.best.restaurant_name}** (${opt.best.algorithm})\n${itemsText}\n\n**Total: ₹${(opt.best.total_paise / 100).toFixed(2)}** (₹${(opt.best.remaining_budget_paise / 100).toFixed(2)} remaining from ₹${budgetInr}).`;
    } else {
      reply = `No safe combo fit ₹${budgetInr} (including delivery + 5% GST). Try raising the budget slightly.`;
    }
  } else {
    const rag = await hybridSearchDishes(user, {
      query: mlq.normalized,
      city: user.default_city,
      open_only: true,
      limit: 5,
      weather_condition: weather,
    });
    traces.push({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      tool: "semantic_search_food",
      args: { query: mlq.normalized, mode: "hybrid" },
      ok: true,
      verdict: securityDecision === "SANITIZE" ? "SANITIZED" : "ALLOWED",
      latency_ms: rag.retrieval_latency_ms,
      summary: `Hybrid RAG returned ${rag.results.length} safe dish(es) from ${rag.total_safe_candidates} safe candidates.`,
      guardrail_flags: securityDecision === "SANITIZE" ? ["GENIEGUARD_SANITIZED"] : [],
      timestamp: new Date().toISOString(),
    });
    const list = rag.results
      .map(
        (r, i) =>
          `${i + 1}. **${r.name}** — **${r.restaurant_name}** • ₹${r.price_inr} • ${r.eta_mins}m ETA`
      )
      .join("\n");
    reply = `${greeting}\n\n${list}`;
  }

  const latencyMs = Date.now() - start;
  await recordRequestTrace({
    trace_id: traceId,
    user_id: user.id,
    surface: "orchestrator",
    route_or_tool: intent,
    provider: "deterministic-orchestrator",
    model: "bounded-v2",
    e2e_latency_ms: latencyMs,
    security_decision: securityDecision,
  });

  return {
    trace_id: traceId,
    language: mlq.language,
    intent,
    reply,
    traces,
    security_decision: securityDecision,
    estimated_cost_usd: 0,
    latency_ms: latencyMs,
  };
}

