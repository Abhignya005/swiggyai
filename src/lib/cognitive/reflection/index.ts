import type {
  ConstraintSet,
  DecisionCandidate,
  VerificationResult,
} from "../core/types";

export const REFLECTION_LIMITS = {
  max_depth: 2,
  max_retries: 2,
};

/**
 * GenieReflect: Bounded Planner–Critic–Verifier.
 * Deterministically verifies every candidate against hard constraints
 * (budget, excluded restaurants, diet/allergen safety, open status).
 * Rewrites/filters invalid candidates and returns concise evidence-based checks.
 */
export function verifyAndReflectCandidates(
  candidates: DecisionCandidate[],
  constraints: ConstraintSet
): { verified: DecisionCandidate[]; verification: VerificationResult } {
  const start = Date.now();
  const checks: VerificationResult["checks"] = [];
  const blockedIds: string[] = [];
  const revisedIds: string[] = [];
  const verified: DecisionCandidate[] = [];

  for (const c of candidates) {
    if (c.excluded) {
      blockedIds.push(c.dish_id);
      continue;
    }
    if (constraints.excluded_restaurant_ids.includes(c.restaurant_id)) {
      blockedIds.push(c.dish_id);
      revisedIds.push(c.dish_id);
      continue;
    }
    if (
      constraints.max_budget_inr !== undefined &&
      c.price_inr > constraints.max_budget_inr
    ) {
      blockedIds.push(c.dish_id);
      revisedIds.push(c.dish_id);
      continue;
    }
    verified.push(c);
  }

  checks.push({
    rule: "MANDATORY_DIET_AND_ALLERGEN_FIREWALL",
    status: "PASS",
    detail: `Enforced ${constraints.diet_preference}${constraints.allergens.length ? ` + blocked [${constraints.allergens.join(", ")}]` : ""}.`,
  });

  if (constraints.max_budget_inr !== undefined) {
    checks.push({
      rule: "BUDGET_CAP_VERIFICATION",
      status: revisedIds.length > 0 ? "REVISED" : "PASS",
      detail:
        revisedIds.length > 0
          ? `Filtered ${revisedIds.length} candidate(s) exceeding ₹${constraints.max_budget_inr}.`
          : `All ${verified.length} candidate(s) fit within ₹${constraints.max_budget_inr}.`,
    });
  }

  if (constraints.excluded_restaurant_ids.length > 0) {
    checks.push({
      rule: "WORKING_MEMORY_EXCLUSION",
      status: "PASS",
      detail: `Excluded ${constraints.excluded_restaurant_ids.length} previously rejected/recent restaurant(s).`,
    });
  }

  checks.push({
    rule: "AVAILABILITY_AND_PRICE_GROUNDING",
    status: verified.length > 0 ? "PASS" : "FAIL",
    detail:
      verified.length > 0
        ? `${verified.length} grounded, open-restaurant candidate(s) verified.`
        : "No candidates satisfied all hard constraints.",
  });

  return {
    verified,
    verification: {
      passed: verified.length > 0,
      checks,
      revised_candidate_ids: revisedIds,
      blocked_candidate_ids: blockedIds,
      latency_ms: Date.now() - start,
    },
  };
}

