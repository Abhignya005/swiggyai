import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export type MetacognitiveDecision =
  | "PROCEED"
  | "ASK_CLARIFICATION"
  | "RUN_DETERMINISTIC_CHECK"
  | "PRESENT_UNCERTAINTY"
  | "ABSTAIN_SAFELY";

export interface MetacognitiveCheckResult {
  decision: MetacognitiveDecision;
  checks: string[];
  uncertainty_note: string | null;
}

/**
 * GenieMeta: Metacognitive controller that checks whether the system has
 * enough reliable information before responding. Never exposes chain-of-thought.
 */
export async function evaluateMetacognition(
  userId: string,
  requestId: string,
  state: {
    intent_understood: boolean;
    constraints_known: boolean;
    missing_info_count: number;
    has_incomplete_ingredients: boolean;
    requires_medical_guarantee?: boolean;
    candidate_count: number;
  }
): Promise<MetacognitiveCheckResult> {
  const checks: string[] = [];
  let decision: MetacognitiveDecision = "PROCEED";
  let uncertaintyNote: string | null = null;

  if (state.requires_medical_guarantee) {
    decision = "ABSTAIN_SAFELY";
    uncertaintyNote = "Cannot provide medical guarantees or allergen-free certification.";
    checks.push("Medical safety boundary enforced.");
  } else if (!state.intent_understood || state.missing_info_count >= 2) {
    decision = "ASK_CLARIFICATION";
    uncertaintyNote = "Key details are missing; asking a concise clarification question.";
    checks.push("Detected insufficient request parameters.");
  } else if (state.candidate_count === 0) {
    decision = "RUN_DETERMINISTIC_CHECK";
    uncertaintyNote = "No matches found under current constraints; suggest adjusting budget or filters.";
    checks.push("Zero candidates passed strict constraints.");
  } else if (state.has_incomplete_ingredients) {
    decision = "PRESENT_UNCERTAINTY";
    uncertaintyNote = "Current prices are verified, but ingredient information is incomplete.";
    checks.push("Ingredient provenance partially incomplete.");
  } else {
    checks.push("All required constraints and sources checked.");
  }

  const db = await ensureDatabaseReady();
  await db.run(
    `INSERT INTO metacognitive_verifications (
      id, request_id, user_id, decision, checks_json, uncertainty_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      `meta_${crypto.randomUUID().slice(0, 10)}`,
      requestId,
      userId,
      decision,
      JSON.stringify(checks),
      uncertaintyNote,
      new Date().toISOString(),
    ]
  );

  return { decision, checks, uncertainty_note: uncertaintyNote };
}
