import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { isConsentGranted } from "../core/consent";
import { storeCognitiveMemory } from "../memory";
import { getTasteProfile, updateTasteProfile } from "../taste-twin";
import type { FeedbackEvent } from "../core/types";

/**
 * GenieLearn: Consent-based explicit feedback learning.
 * Never modifies mandatory diet_preference, allergens, or budget caps.
 */
export async function submitFoodFeedback(input: {
  user_id: string;
  dish_id?: string | null;
  restaurant_id?: string | null;
  dish_name?: string;
  taste_rating: number;
  spice_fit?: "TOO_MILD" | "JUST_RIGHT" | "TOO_SPICY";
  portion_fit?: "TOO_SMALL" | "JUST_RIGHT" | "TOO_LARGE";
  price_fit?: "GREAT_VALUE" | "FAIR" | "EXPENSIVE";
  would_reorder?: boolean;
  notes?: string;
}): Promise<{ saved: boolean; feedback?: FeedbackEvent; taste_updated: boolean; note: string }> {
  const consent = await isConsentGranted(input.user_id, "feedback_learning");
  if (!consent) {
    return {
      saved: false,
      taste_updated: false,
      note: "Feedback learning is disabled in your consent settings.",
    };
  }

  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  const id = `fb_${crypto.randomUUID().slice(0, 10)}`;
  const rating = Math.max(1, Math.min(5, Math.round(input.taste_rating)));
  const spiceFit = input.spice_fit || "JUST_RIGHT";
  const portionFit = input.portion_fit || "JUST_RIGHT";
  const priceFit = input.price_fit || "FAIR";
  const wouldReorder = input.would_reorder ?? rating >= 4;

  await db.run(
    `INSERT INTO user_feedback_events (
      id, user_id, dish_id, restaurant_id, taste_rating, spice_fit,
      portion_fit, price_fit, would_reorder, notes, context_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
    [
      id,
      input.user_id,
      input.dish_id ?? null,
      input.restaurant_id ?? null,
      rating,
      spiceFit,
      portionFit,
      priceFit,
      wouldReorder ? 1 : 0,
      (input.notes || "").slice(0, 300),
      now,
    ]
  );

  const curTaste = await getTasteProfile(input.user_id);
  let nextSpice = curTaste.spiciness;
  if (spiceFit === "TOO_SPICY") nextSpice = Math.max(0.1, curTaste.spiciness - 0.12);
  else if (spiceFit === "TOO_MILD") nextSpice = Math.min(0.95, curTaste.spiciness + 0.12);

  await updateTasteProfile(input.user_id, {
    spiciness: nextSpice,
    source_type: "INFERRED",
    source_ref: `feedback:${id}`,
  });

  if (rating <= 2 && input.dish_name) {
    await storeCognitiveMemory({
      user_id: input.user_id,
      memory_type: "NEGATIVE",
      title: `Disliked ${input.dish_name}`,
      content: `Rated ${rating}/5 (${spiceFit}). ${input.notes || ""}`.trim(),
      source: "feedback",
      related_entity_ids: input.dish_id ? [input.dish_id] : [],
    });
  } else if (rating >= 4 && input.dish_name) {
    await storeCognitiveMemory({
      user_id: input.user_id,
      memory_type: "EPISODIC",
      title: `Enjoyed ${input.dish_name}`,
      content: `Rated ${rating}/5. Would reorder: ${wouldReorder ? "yes" : "no"}.`,
      source: "feedback",
      related_entity_ids: input.dish_id ? [input.dish_id] : [],
    });
  }

  return {
    saved: true,
    taste_updated: true,
    note: "Feedback recorded and soft taste profile updated (mandatory diet/allergen rules unchanged).",
    feedback: {
      id,
      user_id: input.user_id,
      dish_id: input.dish_id ?? null,
      restaurant_id: input.restaurant_id ?? null,
      taste_rating: rating,
      spice_fit: spiceFit,
      portion_fit: portionFit,
      price_fit: priceFit,
      would_reorder: wouldReorder,
      notes: input.notes || "",
      created_at: now,
    },
  };
}

export async function listFeedbackHistory(userId: string, limit = 20): Promise<FeedbackEvent[]> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string;
    user_id: string;
    dish_id: string | null;
    restaurant_id: string | null;
    taste_rating: number;
    spice_fit: FeedbackEvent["spice_fit"];
    portion_fit: FeedbackEvent["portion_fit"];
    price_fit: FeedbackEvent["price_fit"];
    would_reorder: number;
    notes: string;
    created_at: string;
  }>("SELECT * FROM user_feedback_events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?", [
    userId,
    limit,
  ]);

  return rows.map((r) => ({
    ...r,
    would_reorder: Boolean(r.would_reorder),
  }));
}

