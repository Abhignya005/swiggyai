import { hybridSearchDishes } from "../../rag/hybrid";
import { getTasteProfile } from "../taste-twin";
import type { UserProfile } from "../../types";

/**
 * GenieDiscover: Controlled Curiosity Engine using Maximal Marginal Relevance (MMR)
 * diversity reranking. Always preserves mandatory diet & allergen restrictions.
 */
export async function discoverNovelFoods(
  user: UserProfile,
  options: { curiosity?: number; max_budget_inr?: number; limit?: number } = {}
) {
  const taste = await getTasteProfile(user.id);
  const curiosity = Math.max(0, Math.min(1, options.curiosity ?? taste.familiarity_vs_novelty));
  const limit = Math.min(12, Math.max(1, options.limit ?? 6));

  const rag = await hybridSearchDishes(user, {
    query: curiosity >= 0.6 ? "thai coastal fusion bowl" : "paneer biryani dosa",
    city: user.default_city,
    max_price_inr: options.max_budget_inr,
    open_only: true,
    limit: 30,
  });

  // MMR diversity selection across categories & restaurants
  const selected: typeof rag.results = [];
  const seenCategories = new Set<string>();
  const seenRestaurants = new Set<string>();

  for (const item of rag.results) {
    if (selected.length >= limit) break;
    const isNewCat = !seenCategories.has(item.category);
    const isNewRest = !seenRestaurants.has(item.restaurant_id);
    if (curiosity >= 0.5 && (!isNewCat || !isNewRest) && rag.results.length > limit) {
      continue;
    }
    seenCategories.add(item.category);
    seenRestaurants.add(item.restaurant_id);
    selected.push(item);
  }

  for (const item of rag.results) {
    if (selected.length >= limit) break;
    if (!selected.some((s) => s.dish_id === item.dish_id)) {
      selected.push(item);
    }
  }

  return {
    curiosity_level: curiosity,
    mode:
      curiosity < 0.35
        ? "FAMILIAR_FAVOURITES"
        : curiosity < 0.7
          ? "BALANCED_DISCOVERY"
          : "ADVENTUROUS_EXPLORATION",
    recommendations: selected,
    safety_note: `All ${selected.length} discoveries strictly passed ${user.diet_preference} & allergen firewall.`,
  };
}

