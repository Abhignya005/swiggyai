import { listPantryItems, recommendPantryRecipes } from "../../cognitive/pantry";
import { getWeatherCondition } from "../../commerce/kernel";
import type { UserProfile } from "../../types";

export type DisruptionType =
  | "HEAVY_RAIN"
  | "RESTAURANT_CLOSED"
  | "POWER_OUTAGE"
  | "LIMITED_EQUIPMENT"
  | "NETWORK_FAILURE";

/**
 * GenieEmergency: Disruption-aware meal planning (NOT an emergency response service).
 * Suggests safe pantry/low-equipment alternatives without auto-placing orders.
 */
export async function buildDisruptionPlan(user: UserProfile, type: DisruptionType) {
  const weather = await getWeatherCondition();
  const pantry = await listPantryItems(user.id);
  const recipes = await recommendPantryRecipes(user);

  const suggestions: string[] = [];
  if (type === "POWER_OUTAGE" || type === "LIMITED_EQUIPMENT") {
    suggestions.push("Prioritize no-cook or single-pot dishes using available pantry items.");
  } else if (type === "HEAVY_RAIN") {
    suggestions.push("Expect delivery delays; consider nearby kitchens or quick home meals.");
  } else if (type === "RESTAURANT_CLOSED") {
    suggestions.push("Switch to an open alternative with matching diet & allergy checks.");
  } else {
    suggestions.push("Use saved offline pantry & recipes; online checkout pauses until reconnected.");
  }

  return {
    disruption_type: type,
    current_weather_signal: weather,
    disclaimer: "Meal-planning aid only — not an emergency or medical response service.",
    pantry_items_available: pantry.length,
    suggestions,
    cook_alternatives: recipes.recipes.slice(0, 3),
    auto_order_placed: false,
  };
}
