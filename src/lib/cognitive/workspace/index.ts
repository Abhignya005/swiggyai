import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import type { UserProfile } from "../../types";
import { applySelectiveAttention } from "../attention";
import { gatherCognitiveContext } from "../context";
import { updateWorkingMemoryFromTurn } from "../core/attention";
import { runCognitiveExecutive } from "../core/executive";
import { publishCognitiveEvent } from "../event-bus";
import { createPersistentGoal, extractDeepGoal, type ExtractedGoal } from "../goals";
import { searchCognitiveMemories } from "../memory";
import { isFeatureEnabled } from "../policies/feature-flags";

export interface WorkspaceResult {
  workspace_id: string;
  request_id: string;
  mode: "FAST_PATH" | "DEEP_COGNITIVE";
  goal: ExtractedGoal;
  attention: {
    tokens_before: number;
    tokens_after: number;
    selected_count: number;
    dropped_count: number;
  };
  clarification_question: string | null;
  executive_reply: string | null;
  verified_candidate_count: number;
  latency_ms: number;
}

/**
 * GlobalCognitiveWorkspace (GenieConscious):
 * Single unified cognitive pipeline connecting Perception → Intent/Goal →
 * Selective Attention → Memory → Executive/Council/Reflection → Event Bus.
 * Uses a lightweight fast path for trivial queries and deep mode for complex goals.
 */
export async function runGlobalCognitiveWorkspace(
  user: UserProfile,
  query: string,
  options: { session_id?: string; force_deep?: boolean } = {}
): Promise<WorkspaceResult> {
  const start = Date.now();
  const requestId = `gws_${crypto.randomUUID().slice(0, 10)}`;
  const workspaceId = `ws_${crypto.randomUUID().slice(0, 10)}`;
  const sessionId = options.session_id || "default";

  if (isFeatureEnabled("ENABLE_COGNITIVE_EVENT_BUS")) {
    await publishCognitiveEvent({
      user_id: user.id,
      correlation_id: requestId,
      event_type: "USER_REQUEST_RECEIVED",
      payload: { length: query.length, session_id: sessionId },
    });
  }

  // 1. Deep Goal Understanding
  const goal = extractDeepGoal(query);
  let goalId: string | null = null;
  if (isFeatureEnabled("ENABLE_GOAL_MANAGER") && goal.goal_type !== "IMMEDIATE") {
    const saved = await createPersistentGoal(user.id, goal, requestId);
    goalId = saved.id;
  }

  // 2. Context & Working Memory
  const { constraints } = await updateWorkingMemoryFromTurn(user, query, sessionId);
  const ctx = await gatherCognitiveContext(user, requestId, constraints, { query });

  // 3. Selective Attention Compression (Mandatory constraints NEVER dropped)
  const memories = isFeatureEnabled("ENABLE_EPISODIC_MEMORY")
    ? await searchCognitiveMemories(user.id, { query, limit: 6 })
    : [];

  const attention = await applySelectiveAttention(
    user.id,
    requestId,
    [
      {
        id: "c_diet",
        tier: "MANDATORY_CONSTRAINT",
        label: "Diet",
        text: user.diet_preference,
        score: 1.0,
      },
      ...(user.allergens.length
        ? [
            {
              id: "c_allergens",
              tier: "MANDATORY_CONSTRAINT" as const,
              label: "Allergens",
              text: user.allergens.join(", "),
              score: 1.0,
            },
          ]
        : []),
      {
        id: "w_weather",
        tier: "WORKING_CONTEXT",
        label: "Context",
        text: `${ctx.time_of_day}, ${ctx.weather}, ${ctx.city}${ctx.expressed_mood ? `, mood:${ctx.expressed_mood}` : ""}`,
        score: 0.85,
      },
      ...memories.map((m) => ({
        id: m.id,
        tier: "RELEVANT_MEMORY" as const,
        label: m.memory_type,
        text: `${m.title}: ${m.content}`,
        score: m.score ?? 0.6,
      })),
    ],
    280
  );

  // Determine fast path vs deep cognitive path
  const isComplex =
    Boolean(options.force_deep) ||
    goal.goal_type !== "IMMEDIATE" ||
    Boolean(ctx.expressed_mood) ||
    Boolean(constraints.max_budget_inr) ||
    memories.length > 0;
  const mode: WorkspaceResult["mode"] = isComplex ? "DEEP_COGNITIVE" : "FAST_PATH";

  let executiveReply: string | null = null;
  let verifiedCount = 0;

  if (mode === "DEEP_COGNITIVE" && !goal.clarification_needed) {
    const exec = await runCognitiveExecutive({
      request_id: requestId,
      user,
      query,
      session_id: sessionId,
      budget_inr: goal.constraints.budget_inr,
      deadline_ms: 15_000,
      max_tool_calls: 6,
      max_retries: 2,
      max_cost_usd: 0.05,
    });
    executiveReply = exec.reply;
    verifiedCount = exec.candidates.length;
    await publishCognitiveEvent({
      user_id: user.id,
      correlation_id: requestId,
      event_type: exec.verification.passed ? "VERIFICATION_PASSED" : "VERIFICATION_FAILED",
      payload: { verified_count: verifiedCount },
    });
  }

  const latencyMs = Date.now() - start;
  const db = await ensureDatabaseReady();
  await db.run(
    `INSERT INTO cognitive_workspaces (
      id, user_id, session_id, request_id, active_goal_id, mode,
      state_json, budget_json, outcome_json, latency_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      workspaceId,
      user.id,
      sessionId,
      requestId,
      goalId,
      mode,
      JSON.stringify({ weather: ctx.weather, mood: ctx.expressed_mood, goal_type: goal.goal_type }),
      JSON.stringify({ max_tool_calls: 6, max_cost_usd: 0.05, timeout_ms: 15_000 }),
      JSON.stringify({ verified_count: verifiedCount, clarification: goal.clarification_needed }),
      latencyMs,
      new Date().toISOString(),
    ]
  );

  return {
    workspace_id: workspaceId,
    request_id: requestId,
    mode,
    goal,
    attention: {
      tokens_before: attention.tokens_before,
      tokens_after: attention.tokens_after,
      selected_count: attention.selected.length,
      dropped_count: attention.dropped_count,
    },
    clarification_question: goal.clarification_question,
    executive_reply: executiveReply,
    verified_candidate_count: verifiedCount,
    latency_ms: latencyMs,
  };
}
