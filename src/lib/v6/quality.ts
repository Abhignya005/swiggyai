import type { SanitizedDishView, SanitizedRestaurantView } from "../types";

export interface QualityBreakdown {
  score_0_to_100: number;
  grade: "HIGH" | "MEDIUM" | "LIMITED";
  label: string;
  disclaimer: string;
  dimensions: Array<{
    name: string;
    status: "VERIFIED" | "ESTIMATED" | "UNKNOWN";
    points: number;
    max_points: number;
    note: string;
  }>;
}

/**
 * GenieQuality — Deterministic information completeness & reliability score.
 * Explicitly measures documentation completeness, NOT probability of food safety.
 */
export function evaluateFoodQuality(
  restaurant: SanitizedRestaurantView,
  dish: SanitizedDishView,
  hasGraphIngredients = false
): QualityBreakdown {
  const dims: QualityBreakdown["dimensions"] = [
    {
      name: "Price & Availability",
      status: dish.is_available && restaurant.is_open ? "VERIFIED" : "ESTIMATED",
      points: dish.price_inr > 0 ? 25 : 0,
      max_points: 25,
      note: `Live catalog price ₹${dish.price_inr} · ${restaurant.is_open ? "Restaurant open" : "Restaurant closed"}`,
    },
    {
      name: "Description Sanitization",
      status: dish.injection_flagged ? "ESTIMATED" : "VERIFIED",
      points: dish.injection_flagged ? 10 : 20,
      max_points: 20,
      note: dish.injection_flagged
        ? "Untrusted prompt-like text was neutralized & fenced"
        : "Clean merchant description",
    },
    {
      name: "Dietary Tags",
      status: "VERIFIED",
      points: 20,
      max_points: 20,
      note: `${dish.diet_tag}${dish.is_jain_compatible ? " · Jain-compatible" : ""}`,
    },
    {
      name: "Allergen Documentation",
      status: dish.allergens.length > 0 ? "VERIFIED" : "UNKNOWN",
      points: dish.allergens.length > 0 ? 20 : 10,
      max_points: 20,
      note:
        dish.allergens.length > 0
          ? `Declared: ${dish.allergens.join(", ")} (cross-contamination still unverified)`
          : "No allergens declared — verify with kitchen for severe allergies",
    },
    {
      name: "Ingredient Graph Evidence",
      status: hasGraphIngredients ? "VERIFIED" : "UNKNOWN",
      points: hasGraphIngredients ? 15 : 5,
      max_points: 15,
      note: hasGraphIngredients
        ? "Linked to structured ingredient knowledge graph"
        : "No full ingredient breakdown linked yet",
    },
  ];

  const score = dims.reduce((s, d) => s + d.points, 0);
  const grade: QualityBreakdown["grade"] =
    score >= 80 ? "HIGH" : score >= 60 ? "MEDIUM" : "LIMITED";

  return {
    score_0_to_100: score,
    grade,
    label:
      grade === "HIGH"
        ? "High documentation completeness"
        : grade === "MEDIUM"
          ? "Moderate documentation completeness"
          : "Limited documentation — verify with kitchen",
    disclaimer:
      "Reliability measures documentation completeness only — never a guarantee of medical allergen safety.",
    dimensions: dims,
  };
}

