import crypto from "node:crypto";
import { z } from "zod";
import { getMenu, getWeatherCondition, searchRestaurants } from "../commerce/kernel";
import { ensureDatabaseReady } from "../db";
import { evaluateFoodQuality, type QualityBreakdown } from "./quality";
import { computeTrueCost, rankByTrueCost, type TrueCostBreakdown } from "./true-cost";
import { buildFoodDna } from "./food-dna";
import { getDishImage } from "../ui/food-images";
import type { SanitizedDishView, SanitizedRestaurantView, UserProfile } from "../types";

export const mealSpecSchema = z.object({
  raw_prompt: z.string().min(1).max(600),
  people: z.number().int().min(1).max(25),
  budget_inr: z.number().int().min(50).max(50000),
  city: z.string().min(1).max(60),
  max_eta_mins: z.number().int().min(10).max(180).optional(),
  require_jain_count: z.number().int().min(0).max(25),
  allergens_avoided: z.array(z.string()),
  hard_constraints: z.array(z.string()),
  soft_preferences: z.array(z.string()),
  prefer_spicy: z.boolean(),
  no_hidden_fees: z.boolean(),
  diet: z.enum(["ANY", "VEG", "PURE_VEG", "JAIN", "VEGAN", "EGGETARIAN"]),
});

export type MealSpec = z.infer<typeof mealSpecSchema>;

export interface CompiledMealItem {
  dish_id: string;
  name: string;
  role: "MAIN" | "BREAD_OR_RICE" | "SIDE_OR_BEVERAGE" | "JAIN_MEAL";
  quantity: number;
  unit_price_inr: number;
  line_total_inr: number;
  diet_tag: string;
  is_jain_compatible: boolean;
  spice_level: string;
  image: string;
  quality: QualityBreakdown;
}

export interface CompiledMealPlan {
  plan_id: string;
  restaurant_id: string;
  restaurant_name: string;
  area: string;
  city: string;
  rating: number;
  eta_mins: number;
  items: CompiledMealItem[];
  true_cost: TrueCostBreakdown;
  avg_quality_score: number;
  taste_match_pct: number;
  satisfies_all_hard_constraints: boolean;
  constraints_checked: string[];
  explanation: string;
}

export interface CompilationResult {
  compilation_id: string;
  compiled_at: string;
  spec: MealSpec;
  feasible: boolean;
  candidate_restaurants_checked: number;
  candidates_rejected: number;
  rejection_summary: Record<string, number>;
  plans: CompiledMealPlan[];
  conflicts: Array<{ code: string; detail: string; flexible_suggestion: string }>;
  safety_note: string;
}

const WORD_PEOPLE: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

export function parseMealSpec(user: UserProfile, rawPrompt: string): MealSpec {
  const lower = rawPrompt.toLowerCase();

  let people = 2;
  const pMatch = lower.match(/(?:for|people|friends|guests|persons?)\s*(?:of\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:people|friends|guests|persons?)/i);
  if (pMatch) {
    const token = (pMatch[1] || pMatch[2] || "2").toLowerCase();
    people = Math.max(1, Math.min(25, WORD_PEOPLE[token] ?? Number(token) ?? 2));
  }

  let budget = 800;
  const bMatch =
    rawPrompt.match(/(?:under|below|within|max|budget(?:\s*of|\s*is)?)\s*₹?\s*([\d,]+)/i) ??
    rawPrompt.match(/₹\s*([\d,]+)/);
  if (bMatch) {
    budget = Math.max(50, Math.min(50000, Number(bMatch[1].replace(/,/g, ""))));
  }

  const etaMatch = lower.match(/(?:within|under|in)\s*(\d{2,3})\s*(?:min|mins|minutes)/i);
  const max_eta_mins = etaMatch ? Math.min(180, Math.max(15, Number(etaMatch[1]))) : undefined;

  let require_jain_count = 0;
  if (/\bjain\b/i.test(lower)) {
    const jMatch = lower.match(/(\d+|one|two|three)\s*(?:person|people|meal|is|wants)?\s*jain|jain\s*(?:meal|food)?\s*(?:for\s*)?(\d+|one|two)/i);
    const jt = (jMatch?.[1] || jMatch?.[2] || "1").toLowerCase();
    require_jain_count = Math.min(people, WORD_PEOPLE[jt] ?? Number(jt) ?? 1);
  }
  if (user.diet_preference === "JAIN") {
    require_jain_count = people;
  }

  const diet =
    user.diet_preference === "JAIN"
      ? "JAIN"
      : user.diet_preference === "VEGAN" || /\bvegan\b/i.test(lower)
        ? "VEGAN"
        : user.diet_preference === "PURE_VEG" || user.diet_preference === "VEG" || /\b(veg|vegetarian)\b/i.test(lower)
          ? "PURE_VEG"
          : user.diet_preference;

  const allergens = new Set<string>(user.allergens || []);
  for (const [kw, tag] of [
    ["peanut", "PEANUTS"],
    ["groundnut", "PEANUTS"],
    ["dairy", "DAIRY"],
    ["gluten", "GLUTEN"],
    ["nut", "TREE_NUTS"],
    ["soy", "SOY"],
    ["egg", "EGG"],
    ["shellfish", "SHELLFISH"],
    ["sesame", "SESAME"],
  ]) {
    if (new RegExp(`(?:no|avoid|without)\\s+${kw}s?`, "i").test(lower)) {
      allergens.add(tag);
    }
  }

  const prefer_spicy = /\bspicy|mirchi|hot|teekha\b/i.test(lower);
  const no_hidden_fees = /\bno\s+hidden|true\s+cost|final\s+price|delivery\s+charge/i.test(lower);

  const city =
    ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].find((c) =>
      lower.includes(c.toLowerCase())
    ) ||
    user.default_city ||
    "Bengaluru";

  const hard_constraints: string[] = [
    `Budget ≤ ₹${budget} total payable (incl. fees & GST)`,
    `Diet: ${diet}`,
  ];
  if (require_jain_count > 0) hard_constraints.push(`At least ${require_jain_count} Jain-compatible meal(s)`);
  if (allergens.size > 0) hard_constraints.push(`Avoid allergens: ${Array.from(allergens).join(", ")}`);
  if (max_eta_mins) hard_constraints.push(`Delivery ETA ≤ ${max_eta_mins} mins`);

  const soft_preferences: string[] = [];
  if (prefer_spicy) soft_preferences.push("Spicy taste profile preferred");
  if (no_hidden_fees) soft_preferences.push("Minimize delivery fees & maximize price transparency");
  soft_preferences.push("Coherent meal composition (Main + Bread/Rice + Side)");

  return mealSpecSchema.parse({
    raw_prompt: rawPrompt.trim(),
    people,
    budget_inr: budget,
    city,
    max_eta_mins,
    require_jain_count,
    allergens_avoided: Array.from(allergens),
    hard_constraints,
    soft_preferences,
    prefer_spicy,
    no_hidden_fees,
    diet,
  });
}

function classifyDishRole(d: SanitizedDishView): "MAIN" | "BREAD_OR_RICE" | "SIDE_OR_BEVERAGE" {
  const hay = `${d.name} ${d.category}`.toLowerCase();
  if (/naan|roti|paratha|kulcha|rice|pulao|bread/i.test(hay)) return "BREAD_OR_RICE";
  if (/lassi|juice|drink|beverage|dessert|jamun|kulfi|raita|salad|soup|starter/i.test(hay)) {
    return "SIDE_OR_BEVERAGE";
  }
  return "MAIN";
}

function composeCoherentMeal(
  rest: SanitizedRestaurantView,
  dishes: SanitizedDishView[],
  spec: MealSpec
): CompiledMealItem[] | null {
  const allowed = dishes.filter((d) => {
    if (d.guardrail_status !== "ALLOWED") return false;
    for (const alg of spec.allergens_avoided) {
      if ((d.allergens as string[]).includes(alg)) return false;
    }
    return true;
  });

  if (allowed.length === 0) return null;

  const picked: CompiledMealItem[] = [];
  let remainingPeople = spec.people;

  // 1. Satisfy Jain share first (hard constraint!)
  if (spec.require_jain_count > 0) {
    const jainDishes = allowed
      .filter((d) => d.is_jain_compatible)
      .sort((a, b) => a.price_inr - b.price_inr);
    if (jainDishes.length === 0) return null;
    const jainChoice = jainDishes[0];
    picked.push({
      dish_id: jainChoice.id,
      name: jainChoice.name,
      role: "JAIN_MEAL",
      quantity: spec.require_jain_count,
      unit_price_inr: jainChoice.price_inr,
      line_total_inr: jainChoice.price_inr * spec.require_jain_count,
      diet_tag: jainChoice.diet_tag,
      is_jain_compatible: true,
      spice_level: jainChoice.spice_level,
      image: getDishImage(jainChoice.name, jainChoice.category),
      quality: evaluateFoodQuality(rest, jainChoice, false),
    });
    remainingPeople -= spec.require_jain_count;
  }

  // 2. Compose coherent mains + sides for remaining people (GenieFusion logic!)
  if (remainingPeople > 0) {
    const score = (d: SanitizedDishView) => {
      const spicyBonus = spec.prefer_spicy && (d.spice_level === "SPICY" || d.spice_level === "EXTRA_SPICY") ? 200 : 0;
      const mainBonus = classifyDishRole(d) === "MAIN" ? 100 : 0;
      const bestBonus = d.is_bestseller ? 40 : 0;
      return spicyBonus + mainBonus + bestBonus - d.price_inr * 0.25;
    };

    const mains = allowed
      .filter((d) => classifyDishRole(d) === "MAIN" && !picked.some((p) => p.dish_id === d.id))
      .sort((a, b) => score(b) - score(a));
    const breads = allowed
      .filter((d) => classifyDishRole(d) === "BREAD_OR_RICE" && !picked.some((p) => p.dish_id === d.id))
      .sort((a, b) => a.price_inr - b.price_inr);
    const sides = allowed
      .filter((d) => classifyDishRole(d) === "SIDE_OR_BEVERAGE" && !picked.some((p) => p.dish_id === d.id))
      .sort((a, b) => a.price_inr - b.price_inr);

    const poolMains = mains.length > 0 ? mains : allowed.sort((a, b) => a.price_inr - b.price_inr);
    const chosenMain = poolMains[0];
    if (chosenMain) {
      picked.push({
        dish_id: chosenMain.id,
        name: chosenMain.name,
        role: "MAIN",
        quantity: remainingPeople,
        unit_price_inr: chosenMain.price_inr,
        line_total_inr: chosenMain.price_inr * remainingPeople,
        diet_tag: chosenMain.diet_tag,
        is_jain_compatible: chosenMain.is_jain_compatible,
        spice_level: chosenMain.spice_level,
        image: getDishImage(chosenMain.name, chosenMain.category),
        quality: evaluateFoodQuality(rest, chosenMain, false),
      });
    }

    // Add coherent bread/rice or side if budget has room
    const baseSub = picked.reduce((s, i) => s + i.line_total_inr, 0);
    const approxHeadroom = spec.budget_inr - Math.round(baseSub * 1.05 + 40);
    if (breads[0] && approxHeadroom >= breads[0].price_inr) {
      const bQty = Math.min(remainingPeople, Math.max(1, Math.floor(approxHeadroom / breads[0].price_inr)));
      picked.push({
        dish_id: breads[0].id,
        name: breads[0].name,
        role: "BREAD_OR_RICE",
        quantity: bQty,
        unit_price_inr: breads[0].price_inr,
        line_total_inr: breads[0].price_inr * bQty,
        diet_tag: breads[0].diet_tag,
        is_jain_compatible: breads[0].is_jain_compatible,
        spice_level: breads[0].spice_level,
        image: getDishImage(breads[0].name, breads[0].category),
        quality: evaluateFoodQuality(rest, breads[0], false),
      });
    } else if (sides[0] && approxHeadroom >= sides[0].price_inr) {
      picked.push({
        dish_id: sides[0].id,
        name: sides[0].name,
        role: "SIDE_OR_BEVERAGE",
        quantity: 1,
        unit_price_inr: sides[0].price_inr,
        line_total_inr: sides[0].price_inr,
        diet_tag: sides[0].diet_tag,
        is_jain_compatible: sides[0].is_jain_compatible,
        spice_level: sides[0].spice_level,
        image: getDishImage(sides[0].name, sides[0].category),
        quality: evaluateFoodQuality(rest, sides[0], false),
      });
    }
  }

  return picked;
}

/**
 * GenieMealCompiler + GenieFusion — Compiles natural language meal goals into
 * verified, budget-checked, coherent restaurant meal plans with constraint debugging.
 */
export async function compileMealRequest(
  user: UserProfile,
  rawPrompt: string,
  overrides?: Partial<{ budget_inr: number; people: number; city: string; max_eta_mins: number }>
): Promise<CompilationResult> {
  const db = await ensureDatabaseReady();
  const weather = await getWeatherCondition(db);

  const parsed = parseMealSpec(user, rawPrompt);
  const spec: MealSpec = {
    ...parsed,
    ...(overrides?.budget_inr ? { budget_inr: overrides.budget_inr } : {}),
    ...(overrides?.people ? { people: overrides.people } : {}),
    ...(overrides?.city ? { city: overrides.city } : {}),
    ...(overrides?.max_eta_mins ? { max_eta_mins: overrides.max_eta_mins } : {}),
  };

  const evalUser: UserProfile = {
    ...user,
    diet_preference: spec.diet,
    allergens: Array.from(new Set([...user.allergens, ...spec.allergens_avoided])),
  };

  const sr = await searchRestaurants(
    evalUser,
    {
      city: spec.city,
      open_only: true,
      limit: 20,
      weather_condition: weather,
    },
    "chat"
  );

  const rejectionSummary: Record<string, number> = {};
  const reject = (code: string) => {
    rejectionSummary[code] = (rejectionSummary[code] ?? 0) + 1;
  };

  const plans: CompiledMealPlan[] = [];
  let minObservedTotal = Infinity;

  for (const r of sr.restaurants) {
    if (spec.max_eta_mins && r.eta_mins > spec.max_eta_mins) {
      reject("EXCEEDS_ETA_DEADLINE");
      continue;
    }

    const menu = await getMenu(evalUser, { restaurant_id: r.id, include_blocked: false }, "chat");
    const items = composeCoherentMeal(r, menu.dishes, spec);
    if (!items || items.length === 0) {
      reject(spec.require_jain_count > 0 ? "NO_JAIN_OR_SAFE_COMBO" : "NO_SAFE_DISHES");
      continue;
    }

    const trueCost = computeTrueCost({
      restaurant_id: r.id,
      restaurant_name: r.name,
      area: r.area,
      city: r.city,
      rating: r.rating,
      eta_mins: r.eta_mins,
      is_open: r.is_open,
      items: items.map((i) => ({
        dish_id: i.dish_id,
        name: i.name,
        quantity: i.quantity,
        unit_price_inr: i.unit_price_inr,
      })),
      servings: spec.people,
      budget_inr: spec.budget_inr,
      weather,
    });

    minObservedTotal = Math.min(minObservedTotal, trueCost.total_inr);

    if (trueCost.total_inr > spec.budget_inr) {
      reject("EXCEEDS_TOTAL_BUDGET");
      continue;
    }

    const avgQuality = Math.round(
      items.reduce((s, i) => s + i.quality.score_0_to_100, 0) / items.length
    );

    const spicyTarget = spec.prefer_spicy ? 75 : 42;
    const avgDishSpice =
      items.reduce((s, i) => s + buildFoodDna({ ...menu.dishes.find((d) => d.id === i.dish_id)!, guardrail_status: "ALLOWED", guardrail_reasons: [] }, r.name).vector.spice, 0) / items.length;
    const tasteMatchPct = Math.round(Math.max(55, 100 - Math.abs(spicyTarget - avgDishSpice) * 0.7));

    plans.push({
      plan_id: `plan_${crypto.randomUUID().slice(0, 8)}`,
      restaurant_id: r.id,
      restaurant_name: r.name,
      area: r.area,
      city: r.city,
      rating: r.rating,
      eta_mins: r.eta_mins,
      items,
      true_cost: trueCost,
      avg_quality_score: avgQuality,
      taste_match_pct: tasteMatchPct,
      satisfies_all_hard_constraints: true,
      constraints_checked: spec.hard_constraints,
      explanation: `Complete payable ₹${trueCost.total_inr} (₹${trueCost.cost_per_serving_inr}/person) saves ₹${trueCost.remaining_budget_inr ?? 0} under your ₹${spec.budget_inr} cap.`,
    });
  }

  const rankedTotals = rankByTrueCost(plans.map((p) => p.true_cost));
  const sortedPlans = rankedTotals
    .map((tc) => plans.find((p) => p.restaurant_id === tc.restaurant_id)!)
    .filter(Boolean)
    .slice(0, 5);

  const conflicts: CompilationResult["conflicts"] = [];
  if (sortedPlans.length === 0) {
    if (rejectionSummary.EXCEEDS_TOTAL_BUDGET) {
      conflicts.push({
        code: "BUDGET_TOO_TIGHT",
        detail: `No safe complete meal for ${spec.people} fitted under ₹${spec.budget_inr} incl. delivery & GST.${Number.isFinite(minObservedTotal) ? ` Lowest verified complete total found was ₹${minObservedTotal}.` : ""}`,
        flexible_suggestion: Number.isFinite(minObservedTotal)
          ? `Try increasing budget to ₹${Math.ceil(minObservedTotal / 50) * 50} or reducing group size.`
          : "Try increasing your budget or choosing fewer accompaniments.",
      });
    }
    if (rejectionSummary.EXCEEDS_ETA_DEADLINE) {
      conflicts.push({
        code: "ETA_DEADLINE_TIGHT",
        detail: `${rejectionSummary.EXCEEDS_ETA_DEADLINE} open kitchen(s) exceeded your ${spec.max_eta_mins} min delivery target.`,
        flexible_suggestion: `Try relaxing delivery time to ${(spec.max_eta_mins ?? 30) + 15} mins.`,
      });
    }
    if (rejectionSummary.NO_JAIN_OR_SAFE_COMBO) {
      conflicts.push({
        code: "LIMITED_JAIN_INVENTORY",
        detail: "Several kitchens had no Jain-compatible meal matching your allergies.",
        flexible_suggestion: "Try searching across all cities while keeping all Jain & allergen restrictions strictly active.",
      });
    }
    if (conflicts.length === 0) {
      conflicts.push({
        code: "NO_FEASIBLE_RESTAURANT",
        detail: `No open restaurant in ${spec.city} matched every hard constraint simultaneously.`,
        flexible_suggestion: "Adjust flexible budget/delivery window — mandatory diet & allergen rules are never relaxed.",
      });
    }
  }

  return {
    compilation_id: `cmp_${crypto.randomUUID().slice(0, 10)}`,
    compiled_at: new Date().toISOString(),
    spec,
    feasible: sortedPlans.length > 0,
    candidate_restaurants_checked: sr.restaurants.length,
    candidates_rejected: sr.restaurants.length - sortedPlans.length,
    rejection_summary: rejectionSummary,
    plans: sortedPlans,
    conflicts,
    safety_note:
      "Mandatory diet, Jain, and allergen restrictions are never relaxed automatically.",
  };
}

