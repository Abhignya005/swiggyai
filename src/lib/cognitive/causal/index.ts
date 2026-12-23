import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface CausalHypothesis {
  id: string;
  user_id: string;
  observation: string;
  candidate_causes: string[];
  confounders: string[];
  evidence_level: "CORRELATION_ONLY" | "USER_CONFIRMED";
  confirmed_cause: string | null;
  created_at: string;
}

/**
 * GenieCausal: Generates candidate causal hypotheses without assuming causation
 * from sparse correlations (e.g. a rejected recommendation could be price, ETA, or portion).
 */
export async function generateCausalHypothesis(
  userId: string,
  observation: string,
  context: { price_inr?: number; eta_mins?: number; unfamiliar_restaurant?: boolean } = {}
): Promise<CausalHypothesis> {
  const candidateCauses: string[] = [];
  if (context.price_inr && context.price_inr > 300) candidateCauses.push("High price relative to typical budget");
  if (context.eta_mins && context.eta_mins > 35) candidateCauses.push("Delivery estimate too slow");
  if (context.unfamiliar_restaurant) candidateCauses.push("Unfamiliar restaurant");
  candidateCauses.push("Dish portion or mood mismatch", "Ingredient or spice preference mismatch");

  const confounders = [
    "Time of day / meal urgency",
    "Weather-related delivery delay",
    "Temporary appetite or schedule change",
  ];

  const id = `chyp_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const db = await ensureDatabaseReady();

  await db.run(
    `INSERT INTO causal_hypotheses (
      id, user_id, observation, candidate_causes_json, confounders_json,
      evidence_level, created_at
    ) VALUES (?, ?, ?, ?, ?, 'CORRELATION_ONLY', ?)`,
    [id, userId, observation.slice(0, 240), JSON.stringify(candidateCauses), JSON.stringify(confounders), now]
  );

  return {
    id,
    user_id: userId,
    observation,
    candidate_causes: candidateCauses,
    confounders,
    evidence_level: "CORRELATION_ONLY",
    confirmed_cause: null,
    created_at: now,
  };
}

export async function confirmCausalCause(
  userId: string,
  hypothesisId: string,
  confirmedCause: string
): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    "UPDATE causal_hypotheses SET evidence_level = 'USER_CONFIRMED', confirmed_cause = ? WHERE id = ? AND user_id = ?",
    [confirmedCause.slice(0, 140), hypothesisId, userId]
  );
  return res.changes > 0;
}
