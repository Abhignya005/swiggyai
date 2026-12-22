import { ensureDatabaseReady } from "../db";
import { evaluateDishGuardrails } from "../policy/engine";
import { evaluateDishIngredientGraph } from "../policy/ingredient-graph";
import { computePreferenceBoost, listUserPreferences } from "./preferences";
import { getDishNutrition } from "./nutrition";
import type { AllergenTag, DishDietTag, SpiceLevel, UserProfile } from "../types";

export interface ExplanationResult {
  dish_id: string;
  dish_name: string;
  restaurant_name: string;
  status: "ALLOWED" | "BLOCKED";
  reason_codes: string[];
  positive_reasons: string[];
  blocking_or_risk_reasons: string[];
  uncertainty_flags: string[];
  sources: string[];
  preference_boost: number;
}

/**
 * Grounded Explainable AI engine.
 * Generates explanations EXCLUSIVELY from actual DB records, guardrail checks,
 * ingredient knowledge graph state, nutrition metadata, and user preferences—
 * never from hallucinated LLM prose!
 */
export async function explainDishRecommendation(
  user: UserProfile,
  dishId: string,
  budgetInr?: number
): Promise<ExplanationResult> {
  const db = await ensureDatabaseReady();
  const row = await db.get<{
    id: string;
    restaurant_id: string;
    restaurant_name: string;
    is_open: number;
    name: string;
    category: string;
    price_inr: number;
    diet_tag: DishDietTag;
    is_jain_compatible: number;
    contains_onion_garlic: number;
    contains_root_veg: number;
    allergens_json: string;
    tags_json: string;
    spice_level: SpiceLevel;
    is_bestseller: number;
    is_available: number;
    sanitized_description: string;
  }>(
    `SELECT d.*, r.name AS restaurant_name, r.is_open
     FROM dishes d INNER JOIN restaurants r ON r.id = d.restaurant_id
     WHERE d.id = ?`,
    [dishId]
  );

  if (!row) throw new Error("DISH_NOT_FOUND");

  const allergens = JSON.parse(row.allergens_json || "[]") as AllergenTag[];
  const tags = JSON.parse(row.tags_json || "[]") as string[];
  const guard = evaluateDishGuardrails(user, {
    name: row.name,
    diet_tag: row.diet_tag,
    is_jain_compatible: Boolean(row.is_jain_compatible),
    contains_onion_garlic: Boolean(row.contains_onion_garlic),
    contains_root_veg: Boolean(row.contains_root_veg),
    allergens,
    tags,
    sanitized_description: row.sanitized_description,
    is_available: Boolean(row.is_available),
  });

  const graph = await evaluateDishIngredientGraph(
    dishId,
    user.allergens,
    user.strict_allergy_mode
  );
  const nutrition = await getDishNutrition(dishId);
  const mem = await listUserPreferences(user);
  const pref = mem.personalization_enabled
    ? computePreferenceBoost(mem.preferences, row)
    : { boost: 0, reasons: [] };

  const positive: string[] = [];
  const risk: string[] = [];
  const uncertainty: string[] = [];
  const codes: string[] = [...pref.reasons];

  if (row.is_open) {
    positive.push(`${row.restaurant_name} is currently open.`);
    codes.push("RESTAURANT_OPEN");
  } else {
    risk.push(`${row.restaurant_name} is currently closed.`);
    codes.push("RESTAURANT_CLOSED");
  }

  if (guard.status === "ALLOWED") {
    positive.push(`Passes ${user.diet_preference} policy and allergen firewall.`);
    codes.push(`MATCHES_DIET_${user.diet_preference}`);
  } else {
    for (const r of guard.reasons) {
      risk.push(r.message);
      codes.push(r.code);
    }
  }

  if (budgetInr !== undefined) {
    if (row.price_inr <= budgetInr) {
      positive.push(`₹${row.price_inr} fits within your ₹${budgetInr} target.`);
      codes.push("WITHIN_BUDGET");
    } else {
      risk.push(`₹${row.price_inr} exceeds your ₹${budgetInr} target.`);
      codes.push("OVER_BUDGET");
    }
  }

  if (row.is_bestseller) {
    positive.push("Marked as a restaurant bestseller.");
    codes.push("BESTSELLER");
  }

  if (graph.has_unknown_uncertainty) {
    uncertainty.push("Ingredient verification incomplete or strict cross-contamination mode active.");
    codes.push("VERIFY_INGREDIENTS");
  }

  if (nutrition.verification_status === "UNKNOWN") {
    uncertainty.push("Nutrition values are unverified (not guessed by AI).");
    codes.push("NUTRITION_UNKNOWN");
  } else if (nutrition.verification_status === "ESTIMATED_SYNTHETIC") {
    uncertainty.push("Nutrition uses synthetic composition estimates.");
  }

  return {
    dish_id: row.id,
    dish_name: row.name,
    restaurant_name: row.restaurant_name,
    status: !row.is_open ? "BLOCKED" : guard.status,
    reason_codes: Array.from(new Set(codes)),
    positive_reasons: positive,
    blocking_or_risk_reasons: risk,
    uncertainty_flags: uncertainty,
    sources: [
      `dishes:${row.id}`,
      `restaurants:${row.restaurant_id}`,
      "ingredient_knowledge_graph:twiggy_graph_v1",
      `nutrition:${nutrition.source}`,
    ],
    preference_boost: pref.boost,
  };
}

