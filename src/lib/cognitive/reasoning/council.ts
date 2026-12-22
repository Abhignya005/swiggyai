import { scoreTasteCompatibility } from "../taste-twin";
import { buildCandidateEvidence } from "../trust";
import type {
  AgentProposal,
  CognitiveContext,
  DecisionCandidate,
  TasteProfile,
} from "../core/types";

export interface RawCandidateInput {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: string;
  spice_level?: string;
  eta_mins: number;
  description?: string;
  rrf_score: number;
  reason_codes: string[];
  calories_kcal?: number | null;
  protein_g?: number | null;
  nutrition_status?: string;
}

/**
 * GenieCouncil: 9-Agent Structured Deliberation Engine.
 * Hard constraints act as non-negotiable vetoes (never weighted).
 * Soft objectives (Taste, Budget, Nutrition, Time, Context, Novelty, Sustainability, Evidence)
 * produce typed AgentProposals for transparent decision explanation.
 */
export function deliberateWithCouncil(
  rawCandidates: RawCandidateInput[],
  taste: TasteProfile,
  context: CognitiveContext
): { candidates: DecisionCandidate[]; proposals: AgentProposal[] } {
  const proposals: AgentProposal[] = [];
  const candidates: DecisionCandidate[] = [];

  for (const c of rawCandidates) {
    const violations: string[] = [];
    if (context.constraints.excluded_restaurant_ids.includes(c.restaurant_id)) {
      violations.push("EXCLUDED_RESTAURANT_IN_WORKING_MEMORY");
    }
    if (
      context.constraints.max_budget_inr !== undefined &&
      c.price_inr > context.constraints.max_budget_inr
    ) {
      violations.push(`EXCEEDS_BUDGET_₹${context.constraints.max_budget_inr}`);
    }

    // 1. Safety Agent (hard veto)
    const safetyScore = violations.length === 0 ? 1 : 0;
    proposals.push({
      agent_name: "SafetyAgent",
      candidate_id: c.dish_id,
      objective_score: safetyScore,
      constraint_violations: violations,
      uncertainty: null,
      reason_codes: violations.length === 0 ? ["SAFETY_VERIFIED"] : violations,
      evidence_ids: [c.dish_id],
    });

    // 2. Taste Agent
    const tasteEval = scoreTasteCompatibility(taste, c);
    proposals.push({
      agent_name: "TasteAgent",
      candidate_id: c.dish_id,
      objective_score: tasteEval.score,
      constraint_violations: [],
      uncertainty: taste.confidence < 0.4 ? "Low taste history confidence" : null,
      reason_codes: tasteEval.reasons.length ? tasteEval.reasons : ["TASTE_NEUTRAL"],
      evidence_ids: [c.dish_id],
    });

    // 3. Budget Agent
    const budgetTarget = context.constraints.max_budget_inr ?? taste.budget_comfort_inr;
    const budgetScore =
      c.price_inr <= budgetTarget
        ? Math.max(0.5, 1 - (c.price_inr / Math.max(1, budgetTarget)) * 0.35)
        : 0.15;
    proposals.push({
      agent_name: "BudgetAgent",
      candidate_id: c.dish_id,
      objective_score: Number(budgetScore.toFixed(3)),
      constraint_violations: c.price_inr > budgetTarget ? ["OVER_SOFT_BUDGET"] : [],
      uncertainty: null,
      reason_codes: [c.price_inr <= budgetTarget ? "WITHIN_BUDGET" : "ABOVE_BUDGET"],
      evidence_ids: [c.dish_id],
    });

    // 4. Nutrition Agent
    const nutritionKnown = c.nutrition_status === "VERIFIED" || c.calories_kcal != null;
    const nutritionScore = nutritionKnown ? (c.protein_g && c.protein_g >= 15 ? 0.85 : 0.65) : 0.45;
    proposals.push({
      agent_name: "NutritionAgent",
      candidate_id: c.dish_id,
      objective_score: nutritionScore,
      constraint_violations: [],
      uncertainty: nutritionKnown ? null : "Nutrition metadata unavailable",
      reason_codes: [nutritionKnown ? "NUTRITION_AVAILABLE" : "NUTRITION_UNKNOWN"],
      evidence_ids: [c.dish_id],
    });

    // 5. Time Agent
    const timeScore = Math.max(0.2, Math.min(1, 1 - (c.eta_mins - 15) / 45));
    proposals.push({
      agent_name: "TimeAgent",
      candidate_id: c.dish_id,
      objective_score: Number(timeScore.toFixed(3)),
      constraint_violations: [],
      uncertainty: "ETA uses predictive fallback",
      reason_codes: [c.eta_mins <= 30 ? "FAST_ETA" : "STANDARD_ETA"],
      evidence_ids: ["eta_predictor"],
    });

    // 6. Context Agent (Weather + Time + Mood)
    let contextScore = 0.6;
    if (context.expressed_mood === "TIRED_COMFORT" && c.eta_mins <= 32) contextScore += 0.2;
    if (context.weather !== "CLEAR" && /soup|biryani|curry|masala|chai|hot/i.test(c.name)) {
      contextScore += 0.2;
    }
    proposals.push({
      agent_name: "ContextAgent",
      candidate_id: c.dish_id,
      objective_score: Math.min(1, Number(contextScore.toFixed(3))),
      constraint_violations: [],
      uncertainty: null,
      reason_codes: [
        context.expressed_mood ? `MOOD_${context.expressed_mood}` : `TIME_${context.time_of_day}`,
      ],
      evidence_ids: [context.request_id],
    });

    // 7. Novelty Agent
    const noveltyScore = Number((0.4 + taste.familiarity_vs_novelty * 0.4).toFixed(3));
    proposals.push({
      agent_name: "NoveltyAgent",
      candidate_id: c.dish_id,
      objective_score: noveltyScore,
      constraint_violations: [],
      uncertainty: null,
      reason_codes: [taste.familiarity_vs_novelty > 0.6 ? "DISCOVERY_MODE" : "FAMILIAR_SAFE"],
      evidence_ids: [c.dish_id],
    });

    // 8. Sustainability Agent (portion & single-dish efficiency)
    const sustScore = /thali|bowl|combo|platter/i.test(c.name) ? 0.78 : 0.6;
    proposals.push({
      agent_name: "SustainabilityAgent",
      candidate_id: c.dish_id,
      objective_score: sustScore,
      constraint_violations: [],
      uncertainty: "Serving size metadata limited",
      reason_codes: ["PORTION_APPROPRIATE"],
      evidence_ids: [c.dish_id],
    });

    // 9. Evidence Agent
    const evidence = buildCandidateEvidence({
      dish_id: c.dish_id,
      restaurant_id: c.restaurant_id,
      price_inr: c.price_inr,
      eta_mins: c.eta_mins,
      diet_tag: c.diet_tag,
      nutrition_status: c.nutrition_status,
    });
    const evScore = nutritionKnown ? 0.88 : 0.72;
    proposals.push({
      agent_name: "EvidenceAgent",
      candidate_id: c.dish_id,
      objective_score: evScore,
      constraint_violations: [],
      uncertainty: nutritionKnown ? null : "Partial nutrition evidence",
      reason_codes: ["PRICE_AND_AVAILABILITY_VERIFIED"],
      evidence_ids: evidence.map((e) => e.id),
    });

    const excluded = violations.length > 0;
    const weightedTotal = excluded
      ? 0
      : Number(
          (
            tasteEval.score * 0.25 +
            budgetScore * 0.2 +
            timeScore * 0.15 +
            contextScore * 0.15 +
            nutritionScore * 0.1 +
            evScore * 0.1 +
            c.rrf_score * 5 * 0.05
          ).toFixed(4)
        );

    candidates.push({
      dish_id: c.dish_id,
      restaurant_id: c.restaurant_id,
      restaurant_name: c.restaurant_name,
      name: c.name,
      category: c.category,
      price_inr: c.price_inr,
      diet_tag: c.diet_tag,
      eta_mins: c.eta_mins,
      total_score: weightedTotal,
      taste_match: tasteEval.score,
      reason_codes: Array.from(new Set([...c.reason_codes, ...tasteEval.reasons])).slice(0, 6),
      evidence,
      excluded,
      exclusion_reason: excluded ? violations.join(", ") : undefined,
    });
  }

  candidates.sort((a, b) => b.total_score - a.total_score);
  return { candidates, proposals };
}

