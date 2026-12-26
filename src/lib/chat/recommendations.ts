import { getMenu, getWeatherCondition, searchRestaurants } from "../commerce/kernel";
import { ensureDatabaseReady } from "../db";
import { evaluateDishIngredientGraph } from "../policy/ingredient-graph";
import { calculatePricing } from "../policy/engine";
import { getDishImage } from "../ui/food-images";
import type {
  DietPreference,
  DishDietTag,
  SpiceLevel,
  UserProfile,
} from "../types";

export type DecisionMode =
  | "balanced"
  | "lowest_price"
  | "fastest"
  | "highest_rated"
  | "variety"
  | "preference_match";

export interface DecisionEvidenceItem {
  label: string;
  value: string;
  trust: "VERIFIED" | "ESTIMATED" | "UNKNOWN";
}

export interface SmartRecommendationCard {
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  area: string;
  cuisines: string[];
  image: string;
  price_inr: number;
  estimated_delivery_fee_inr: number;
  estimated_total_inr: number;
  eta_mins: number;
  rating: number;
  is_open: boolean;
  is_bestseller: boolean;
  diet_tag: DishDietTag;
  is_jain_compatible: boolean;
  spice_level: SpiceLevel;
  allergens: string[];
  guardrail_status: "ALLOWED" | "BLOCKED";
  allergen_evidence_state: "VERIFIED_CLEAR" | "POSSIBLE_OR_UNKNOWN" | "BLOCKED";
  reason: string;
  decision_mode: DecisionMode;
  evidence: DecisionEvidenceItem[];
}

export const DECISION_MODE_LABELS: Record<DecisionMode, string> = {
  balanced: "Balanced",
  lowest_price: "Lowest Total",
  fastest: "Fastest ETA",
  highest_rated: "Top Rated",
  variety: "Meal Variety",
  preference_match: "Preference Match",
};

function parseBudgetLimit(text: string): number | undefined {
  const m = text.match(/(?:under|below|within|max|upto|up\s+to|budget\s*(?:of|is)?)\s*₹?\s*(\d{2,5})/i);
  if (m) return Number(m[1]);
  const r = text.match(/₹\s*(\d{2,5})/);
  if (r) return Number(r[1]);
  return undefined;
}

function extractQueryTerms(text: string): string[] {
  const stop = new Set([
    "find", "show", "me", "give", "order", "get", "want", "need", "some", "something",
    "for", "two", "one", "three", "four", "five", "friends", "people", "under", "below",
    "within", "budget", "avoid", "without", "no", "food", "meal", "meals", "dinner",
    "lunch", "breakfast", "snack", "please", "veg", "vegetarian", "pure", "jain",
    "vegan", "nonveg", "cheap", "best", "good", "quick", "fast", "delivery", "mins",
    "min", "minutes", "dish", "dishes", "restaurant", "restaurants", "cart", "add",
    "peanuts", "peanut", "dairy", "gluten", "nuts", "with", "and", "the", "a", "an",
    "in", "near", "around", "plan", "compare", "from", "to",
  ]);
  return text
    .toLowerCase()
    .replace(/₹\d+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w) && !/^\d+$/.test(w));
}

function scoreCard(
  c: SmartRecommendationCard,
  mode: DecisionMode,
  budget: number | undefined,
  queryTerms: string[],
  userDiet: DietPreference
): number {
  const queryHit = queryTerms.some((t) =>
    `${c.dish_name} ${c.restaurant_name} ${c.cuisines.join(" ")}`.toLowerCase().includes(t)
  )
    ? 1
    : 0;
  const priceNorm = 1 / (1 + c.estimated_total_inr / 250);
  const etaNorm = 1 / (1 + c.eta_mins / 25);
  const ratingNorm = Math.max(0, Math.min(1, (c.rating - 3) / 2));
  const bestNorm = c.is_bestseller ? 1 : 0;
  const budgetBonus = budget && c.estimated_total_inr <= budget ? 0.35 : 0;
  const dietMatch =
    userDiet === "JAIN" && c.is_jain_compatible
      ? 0.25
      : userDiet !== "ANY"
        ? 0.15
        : 0;

  switch (mode) {
    case "lowest_price":
      return priceNorm * 3 + queryHit * 0.8 + budgetBonus + ratingNorm * 0.3;
    case "fastest":
      return etaNorm * 3 + queryHit * 0.8 + ratingNorm * 0.4;
    case "highest_rated":
      return ratingNorm * 3 + queryHit * 0.8 + bestNorm * 0.4 + etaNorm * 0.2;
    case "preference_match":
      return queryHit * 2.2 + dietMatch * 2 + bestNorm * 0.7 + ratingNorm * 0.7 + budgetBonus;
    case "variety":
      return queryHit * 1.4 + ratingNorm * 1.1 + priceNorm * 0.8 + bestNorm * 0.5;
    case "balanced":
    default:
      return queryHit * 1.8 + ratingNorm * 1.2 + priceNorm * 1.0 + etaNorm * 0.9 + bestNorm * 0.3 + budgetBonus;
  }
}

/**
 * Generates server-verified interactive recommendation cards directly from live DB
 * restaurants & menus (never parsed from LLM prose). Hard diet & allergen rules are
 * enforced deterministically BEFORE ranking.
 */
export async function buildSmartRecommendationCards(
  user: UserProfile,
  message: string,
  options?: {
    decisionMode?: DecisionMode;
    limit?: number;
    cityOverride?: string;
    includeOneRejectedForEvidence?: boolean;
  }
): Promise<SmartRecommendationCard[]> {
  const mode: DecisionMode = options?.decisionMode ?? "balanced";
  const limit = Math.max(1, Math.min(6, options?.limit ?? 4));
  const budget = parseBudgetLimit(message);
  const queryTerms = extractQueryTerms(message);

  // Skip card generation for pure cart-action / order-tracking commands
  if (/^(?:track|cancel|preview|show\s+my\s+bill|view\s+cart|confirm|yes|make\s+it|double|remove)/i.test(message.trim())) {
    return [];
  }

  const db = await ensureDatabaseReady();
  const weather = await getWeatherCondition(db);

  const cityMatch = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].find((c) =>
    message.toLowerCase().includes(c.toLowerCase())
  );
  const city = options?.cityOverride || cityMatch || user.default_city || "Bengaluru";

  const dietFilter =
    /\bjain\b/i.test(message) || user.diet_preference === "JAIN"
      ? "JAIN"
      : /\bvegan\b/i.test(message) || user.diet_preference === "VEGAN"
        ? "VEGAN"
        : /\b(pure\s*veg|veg|vegetarian)\b/i.test(message) ||
            user.diet_preference === "VEG" ||
            user.diet_preference === "PURE_VEG"
          ? "PURE_VEG"
          : undefined;

  const restSearch = await searchRestaurants(
    user,
    {
      city,
      diet: dietFilter as never,
      open_only: true,
      limit: 8,
      weather_condition: weather,
    },
    "chat"
  );

  let rests = restSearch.restaurants;
  if (rests.length === 0) {
    const broader = await searchRestaurants(
      user,
      { city, open_only: true, limit: 8, weather_condition: weather },
      "chat"
    );
    rests = broader.restaurants;
  }

  const candidates: SmartRecommendationCard[] = [];

  for (const r of rests.slice(0, 6)) {
    const menu = await getMenu(
      user,
      { restaurant_id: r.id, include_blocked: false, max_price_inr: budget },
      "chat"
    );
    const matching = queryTerms.length
      ? menu.dishes.filter((d) =>
          queryTerms.some((t) => `${d.name} ${d.category} ${d.tags.join(" ")}`.toLowerCase().includes(t))
        )
      : menu.dishes;
    const pool = (matching.length > 0 ? matching : menu.dishes).slice(0, 3);

    for (const d of pool) {
      if (d.guardrail_status !== "ALLOWED") continue;
      const pricing = calculatePricing([{ quantity: 1, unit_price_inr: d.price_inr }], weather);
      const total = pricing.total_inr;
      if (budget && total > budget && budget >= 200) continue;

      const reasonParts: string[] = [];
      if (queryTerms.some((t) => d.name.toLowerCase().includes(t))) reasonParts.push("Matches your craving");
      if (budget && total <= budget) reasonParts.push(`Est. ₹${total} fits ₹${budget}`);
      if (d.is_bestseller) reasonParts.push("Bestseller");
      if (r.rating >= 4.3) reasonParts.push(`Rated ${r.rating.toFixed(1)}`);
      if (r.eta_mins <= 30) reasonParts.push(`Fast ${r.eta_mins}m ETA`);
      if (user.diet_preference === "JAIN" && d.is_jain_compatible) reasonParts.push("Jain-compatible");

      candidates.push({
        dish_id: d.id,
        dish_name: d.name,
        restaurant_id: r.id,
        restaurant_name: r.name,
        city: r.city,
        area: r.area,
        cuisines: r.cuisines,
        image: getDishImage(d.name, d.category),
        price_inr: d.price_inr,
        estimated_delivery_fee_inr: pricing.delivery_fee_inr,
        estimated_total_inr: total,
        eta_mins: r.eta_mins,
        rating: r.rating,
        is_open: r.is_open,
        is_bestseller: d.is_bestseller,
        diet_tag: d.diet_tag,
        is_jain_compatible: d.is_jain_compatible,
        spice_level: d.spice_level,
        allergens: d.allergens,
        guardrail_status: d.guardrail_status,
        allergen_evidence_state:
          user.allergens.length > 0 && d.allergens.length === 0
            ? "POSSIBLE_OR_UNKNOWN"
            : "VERIFIED_CLEAR",
        reason: reasonParts.slice(0, 2).join(" · ") || `Passes ${user.diet_preference.replace("_", " ")} check`,
        decision_mode: mode,
        evidence: [
          {
            label: "Price",
            value: `₹${d.price_inr} item (est. ₹${total} incl. ₹${pricing.delivery_fee_inr} delivery + ₹${pricing.taxes_inr} GST)`,
            trust: "VERIFIED",
          },
          ...(budget
            ? [
                {
                  label: "Budget Check",
                  value: total <= budget ? `Within ₹${budget} budget` : `Above ₹${budget} incl. fees`,
                  trust: "VERIFIED" as const,
                },
              ]
            : []),
          {
            label: "Restaurant Status",
            value: r.is_open ? `Open now · ${r.area}, ${r.city}` : "Closed",
            trust: "VERIFIED",
          },
          {
            label: "Delivery ETA",
            value: `~${r.eta_mins} mins (${r.eta_breakdown.prep_mins}m prep + ${r.eta_breakdown.travel_mins}m travel${r.eta_breakdown.weather_buffer_mins ? ` + ${r.eta_breakdown.weather_buffer_mins}m weather` : ""})`,
            trust: "ESTIMATED",
          },
          {
            label: "Diet Policy",
            value: `${d.diet_tag}${d.is_jain_compatible ? " · Jain-compatible" : ""} vs ${user.diet_preference}`,
            trust: "VERIFIED",
          },
        ],
      });
    }
  }

  // Score and sort deterministically
  const scored = candidates
    .map((c) => ({ c, s: scoreCard(c, mode, budget, queryTerms, user.diet_preference) }))
    .sort((a, b) => b.s - a.s || a.c.estimated_total_inr - b.c.estimated_total_inr || a.c.dish_id.localeCompare(b.c.dish_id));

  // Enforce variety when mode=variety or pick distinct restaurants first
  const selected: SmartRecommendationCard[] = [];
  const usedRestaurants = new Set<string>();
  const usedDishes = new Set<string>();

  for (const { c } of scored) {
    if (selected.length >= limit) break;
    if (usedDishes.has(c.dish_id)) continue;
    if ((mode === "variety" || selected.length < 3) && usedRestaurants.has(c.restaurant_id)) continue;
    usedRestaurants.add(c.restaurant_id);
    usedDishes.add(c.dish_id);
    selected.push(c);
  }
  if (selected.length < limit) {
    for (const { c } of scored) {
      if (selected.length >= limit) break;
      if (usedDishes.has(c.dish_id)) continue;
      usedDishes.add(c.dish_id);
      selected.push(c);
    }
  }

  // Attach real ingredient graph evidence only for the selected top cards
  for (const card of selected) {
    try {
      const graph = await evaluateDishIngredientGraph(
        card.dish_id,
        user.allergens,
        Boolean(user.strict_allergy_mode)
      );
      if (graph.has_unknown_uncertainty) {
        card.allergen_evidence_state = "POSSIBLE_OR_UNKNOWN";
        card.evidence.push({
          label: "Ingredient Graph",
          value: "Incomplete cross-contamination data — verify directly with kitchen for severe allergies.",
          trust: "UNKNOWN",
        });
      } else {
        card.evidence.push({
          label: "Ingredient Graph",
          value:
            user.allergens.length > 0
              ? `No declared matches for ${user.allergens.join(", ")} (kitchen cross-contamination unverified)`
              : `${graph.ingredients.length} linked ingredient(s) reviewed`,
          trust: user.allergens.length > 0 ? "UNKNOWN" : "VERIFIED",
        });
      }
    } catch {
      card.allergen_evidence_state = "POSSIBLE_OR_UNKNOWN";
    }
  }

  return selected;
}

