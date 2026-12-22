import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { hybridSearchDishes } from "../../rag/hybrid";
import { updateWorkingMemoryFromTurn } from "./attention";
import { gatherCognitiveContext } from "../context";
import { formatFencedMemories, searchCognitiveMemories } from "../memory";
import { getTasteProfile } from "../taste-twin";
import { deliberateWithCouncil } from "../reasoning/council";
import { verifyAndReflectCandidates } from "../reflection";
import { isFeatureEnabled } from "../policies/feature-flags";
import type { CognitiveGoal, CognitiveRequest, CognitiveResponse } from "./types";

function classifyCognitiveGoal(query: string): CognitiveGoal {
  const lower = query.toLowerCase();
  if (/what if|simulate|suppose|if another|reduce.*budget/i.test(lower)) {
    return {
      intent: "SIMULATE_WHAT_IF",
      summary: "Run read-only counterfactual meal simulation",
      priority: "INTERACTIVE",
      requires_confirmation: false,
    };
  }
  if (/pantry|fridge|ingredients i have|cook|recipe/i.test(lower)) {
    return {
      intent: "PANTRY_RECIPE",
      summary: "Match pantry ingredients with safe recipes",
      priority: "INTERACTIVE",
      requires_confirmation: false,
    };
  }
  if (/weekly|daily plan|meal plan|schedule/i.test(lower)) {
    return {
      intent: "PLAN_MEALS",
      summary: "Generate multi-day meal plan",
      priority: "INTERACTIVE",
      requires_confirmation: false,
    };
  }
  if (/remember|last friday|previous|enjoyed|memory/i.test(lower)) {
    return {
      intent: "MEMORY_RECALL",
      summary: "Retrieve consented episodic memory and match live dishes",
      priority: "SAFETY_FIRST",
      requires_confirmation: false,
    };
  }
  return {
    intent: "DISCOVER_FOOD",
    summary: "Context-aware, taste-aligned safe food discovery",
    priority: "SAFETY_FIRST",
    requires_confirmation: false,
  };
}

/**
 * Cognitive Executive: Bounded coordinator connecting Attention, Context,
 * Memory, Taste Twin, Hybrid RAG, GenieCouncil, GenieReflect, and GenieTrust.
 * Runs deterministically without requiring an external LLM call.
 */
export async function runCognitiveExecutive(
  req: CognitiveRequest
): Promise<CognitiveResponse> {
  const start = Date.now();
  const stages: CognitiveResponse["stages"] = [];
  const db = await ensureDatabaseReady();

  const recentOrder = await db.get<{ restaurant_id: string }>(
    "SELECT restaurant_id FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 1",
    [req.user.id]
  );

  // 1. Goal & Attention / Working Memory
  const s1 = Date.now();
  const goal = classifyCognitiveGoal(req.query);
  const { constraints } = await updateWorkingMemoryFromTurn(
    req.user,
    req.query,
    req.session_id || "default",
    recentOrder?.restaurant_id ?? null
  );
  if (req.budget_inr) constraints.max_budget_inr = req.budget_inr;
  stages.push({
    stage: "attention_working_memory",
    detail: `Goal=${goal.intent}, Budget=${constraints.max_budget_inr ?? "open"}, Excluded=${constraints.excluded_restaurant_ids.length}`,
    latency_ms: Date.now() - s1,
  });

  // 2. Context Fusion (GenieSense + Mood)
  const s2 = Date.now();
  const context = await gatherCognitiveContext(req.user, req.request_id, constraints, {
    query: req.query,
    explicit_mood: req.explicit_mood,
    meal_occasion: req.meal_occasion,
  });
  stages.push({
    stage: "geniesense_context",
    detail: `${context.time_of_day}, Weather=${context.weather}, Mood=${context.expressed_mood || "none"}`,
    latency_ms: Date.now() - s2,
  });

  // 3. Cognitive Memory & Taste Twin
  const s3 = Date.now();
  const memories = isFeatureEnabled("ENABLE_EPISODIC_MEMORY")
    ? await searchCognitiveMemories(req.user.id, { query: req.query, limit: 5 })
    : [];
  const taste = await getTasteProfile(req.user.id);
  const _fencedContextNote = formatFencedMemories(memories);
  void _fencedContextNote;
  stages.push({
    stage: "memory_and_taste_twin",
    detail: `Retrieved ${memories.length} memories, TasteTwin v${taste.version}`,
    latency_ms: Date.now() - s3,
  });

  // 4. Hybrid RAG Candidate Retrieval (safety-filtered in kernel/rag)
  const s4 = Date.now();
  const rag = await hybridSearchDishes(req.user, {
    query: req.query,
    city: context.city,
    max_price_inr: constraints.max_budget_inr,
    open_only: true,
    limit: 12,
    weather_condition: context.weather,
  });
  stages.push({
    stage: "hybrid_rag",
    detail: `${rag.results.length} candidates (${rag.retrieval_latency_ms}ms)`,
    latency_ms: Date.now() - s4,
  });

  // 5. GenieCouncil 9-Agent Deliberation
  const s5 = Date.now();
  const { candidates, proposals } = deliberateWithCouncil(
    rag.results.map((r) => ({
      dish_id: r.dish_id,
      restaurant_id: r.restaurant_id,
      restaurant_name: r.restaurant_name,
      name: r.name,
      category: r.category,
      price_inr: r.price_inr,
      diet_tag: r.diet_tag,
      eta_mins: r.eta_mins,
      description: r.description,
      rrf_score: r.rrf_score,
      reason_codes: r.reason_codes,
    })),
    taste,
    context
  );
  stages.push({
    stage: "geniecouncil_deliberation",
    detail: `Evaluated ${candidates.length} candidates across 9 agents`,
    latency_ms: Date.now() - s5,
  });

  // 6. GenieReflect Verification
  const s6 = Date.now();
  const { verified, verification } = verifyAndReflectCandidates(candidates, constraints);
  stages.push({
    stage: "geniereflect_verification",
    detail: `Passed=${verification.passed}, Verified=${verified.length}, Blocked=${verification.blocked_candidate_ids.length}`,
    latency_ms: Date.now() - s6,
  });

  // 7. Record Telemetry & Council Decision
  const totalLatency = Date.now() - start;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO cognitive_events (
      id, request_id, user_id, module, event_type, summary, latency_ms, cost_usd, metadata_json, created_at
    ) VALUES (?, ?, ?, 'CognitiveExecutive', ?, ?, ?, 0, ?, ?)`,
    [
      `cevt_${crypto.randomUUID().slice(0, 10)}`,
      req.request_id,
      req.user.id,
      goal.intent,
      `Verified ${verified.length} candidates`,
      totalLatency,
      JSON.stringify({ stages }),
      now,
    ]
  );

  if (verified[0]) {
    await db.run(
      `INSERT INTO council_decisions (
        id, user_id, trace_id, query, selected_dish_id, proposals_json, verification_json, evidence_json, latency_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `cdec_${crypto.randomUUID().slice(0, 10)}`,
        req.user.id,
        req.request_id,
        req.query.slice(0, 240),
        verified[0].dish_id,
        JSON.stringify(proposals.slice(0, 27)),
        JSON.stringify(verification),
        JSON.stringify(verified[0].evidence),
        totalLatency,
        now,
      ]
    );
  }

  const top = verified.slice(0, 3);
  const reply =
    top.length > 0
      ? `🧠 **Genie Cognitive Recommendation** (${context.time_of_day} • ${context.weather}${context.expressed_mood ? ` • Mood: ${context.expressed_mood}` : ""})\n\n` +
        top
          .map(
            (c, i) =>
              `${i + 1}. **${c.name}** — **${c.restaurant_name}** · ₹${c.price_inr} · ${c.eta_mins}m ETA · Taste Match ${(c.taste_match * 100).toFixed(0)}%\n   _${c.reason_codes.slice(0, 3).join(" · ")}_`
          )
          .join("\n")
      : "No open-restaurant dishes matched all your active constraints. Try adjusting your budget or resetting working memory.";

  return {
    request_id: req.request_id,
    goal,
    context,
    memories_used: memories,
    candidates: verified.slice(0, 6),
    council_proposals: proposals.slice(0, 27),
    verification,
    reply,
    stages,
    latency_ms: totalLatency,
  };
}

