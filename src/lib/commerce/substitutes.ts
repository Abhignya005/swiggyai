import { ensureDatabaseReady } from "../db";
import { computeLocalEmbedding, cosineSimilarity } from "../rag/hybrid";
import { evaluateDishGuardrails } from "../policy/engine";
import type { AllergenTag, DishDietTag, SpiceLevel, UserProfile } from "../types";

export interface SubstituteCandidate {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  category: string;
  price_inr: number;
  price_diff_inr: number;
  diet_tag: DishDietTag;
  similarity_score: number;
  reason: string;
}

/**
 * Intelligent Food Substitution Engine.
 * NEVER modifies the cart directly — returns ranked, allergen/diet-safe alternatives
 * for explicit user approval!
 */
export async function findSafeSubstitutes(
  user: UserProfile,
  dishId: string,
  options?: { max_price_inr?: number; limit?: number }
): Promise<{
  original_dish: { id: string; name: string; price_inr: number; category: string } | null;
  requires_user_approval: true;
  substitutes: SubstituteCandidate[];
}> {
  const db = await ensureDatabaseReady();
  const original = await db.get<{
    id: string;
    restaurant_id: string;
    name: string;
    category: string;
    price_inr: number;
    diet_tag: string;
    spice_level: string;
    sanitized_description: string;
  }>(`SELECT * FROM dishes WHERE id = ?`, [dishId]);

  if (!original) {
    return { original_dish: null, requires_user_approval: true, substitutes: [] };
  }

  const origVec = computeLocalEmbedding(
    `${original.name} ${original.category} ${original.diet_tag} ${original.spice_level} ${original.sanitized_description}`
  );

  const candidates = await db.all<{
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
    is_available: number;
    sanitized_description: string;
  }>(
    `SELECT d.*, r.name AS restaurant_name, r.is_open
     FROM dishes d INNER JOIN restaurants r ON r.id = d.restaurant_id
     WHERE d.id != ? AND r.is_open = 1 AND d.is_available = 1`,
    [dishId]
  );

  const maxPrice = options?.max_price_inr;
  const scored: SubstituteCandidate[] = [];

  for (const c of candidates) {
    if (maxPrice !== undefined && c.price_inr > maxPrice) continue;
    const guard = evaluateDishGuardrails(user, {
      name: c.name,
      diet_tag: c.diet_tag,
      is_jain_compatible: Boolean(c.is_jain_compatible),
      contains_onion_garlic: Boolean(c.contains_onion_garlic),
      contains_root_veg: Boolean(c.contains_root_veg),
      allergens: JSON.parse(c.allergens_json || "[]") as AllergenTag[],
      tags: JSON.parse(c.tags_json || "[]") as string[],
      sanitized_description: c.sanitized_description,
      is_available: Boolean(c.is_available),
    });
    if (guard.status === "BLOCKED") continue;

    const cVec = computeLocalEmbedding(
      `${c.name} ${c.category} ${c.diet_tag} ${c.spice_level} ${c.sanitized_description}`
    );
    const sim = cosineSimilarity(origVec, cVec);
    const sameCat = c.category === original.category ? 0.12 : 0;
    const diff = c.price_inr - original.price_inr;
    const score = sim + sameCat - Math.abs(diff) / 2500;

    scored.push({
      dish_id: c.id,
      restaurant_id: c.restaurant_id,
      restaurant_name: c.restaurant_name,
      name: c.name,
      category: c.category,
      price_inr: c.price_inr,
      price_diff_inr: diff,
      diet_tag: c.diet_tag,
      similarity_score: Number(Math.max(0, score).toFixed(3)),
      reason: `Safe ${user.diet_preference} substitute${sameCat > 0 ? ` in ${c.category}` : ""}, ${
        diff === 0 ? "same price" : diff < 0 ? `₹${Math.abs(diff)} cheaper` : `₹${diff} more`
      }.`,
    });
  }

  scored.sort((a, b) => b.similarity_score - a.similarity_score || a.price_inr - b.price_inr);
  return {
    original_dish: {
      id: original.id,
      name: original.name,
      price_inr: original.price_inr,
      category: original.category,
    },
    requires_user_approval: true,
    substitutes: scored.slice(0, Math.min(options?.limit ?? 5, 10)),
  };
}

