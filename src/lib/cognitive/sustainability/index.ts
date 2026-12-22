import { listPantryItems } from "../pantry";
import { viewCart } from "../../commerce/kernel";
import type { UserProfile } from "../../types";

export interface SustainabilityReport {
  group_size: number;
  cart_total_portions: number;
  excess_portions_detected: boolean;
  portion_suggestion: string | null;
  expiring_pantry_items: Array<{ name: string; expires_at: string }>;
  packaging_note: string;
  methodology_note: string;
}

/**
 * GenieEco: Portion-waste & pantry-reuse intelligence.
 * Never invents carbon footprints, water usage, or synthetic impact numbers.
 */
export async function analyzeMealSustainability(
  user: UserProfile,
  groupSize = 1
): Promise<SustainabilityReport> {
  const cart = await viewCart(user, "rest");
  const pantry = await listPantryItems(user.id);

  let totalPortions = 0;
  for (const item of cart.items) {
    const isLarge = /platter|feast|family|bucket|thali/i.test(item.name);
    totalPortions += item.quantity * (isLarge ? 2 : 1);
  }

  const excess = totalPortions > groupSize * 1.6 && totalPortions >= 3;
  const soonCutoff = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const expiring = pantry
    .filter((p) => p.expires_at && p.expires_at <= soonCutoff)
    .map((p) => ({ name: p.name, expires_at: p.expires_at! }));

  return {
    group_size: groupSize,
    cart_total_portions: totalPortions,
    excess_portions_detected: excess,
    portion_suggestion: excess
      ? `Your cart has ~${totalPortions} estimated portions for ${groupSize} person(s). Let us know if the extra portions are intentional for leftovers; we will never reduce quantities automatically.`
      : null,
    expiring_pantry_items: expiring,
    packaging_note: "Cutlery opt-out can be requested at merchant notes when supported.",
    methodology_note:
      "Portion estimates use heuristic item counts; environmental carbon/water metrics are omitted because verified lifecycle data is not present.",
  };
}
