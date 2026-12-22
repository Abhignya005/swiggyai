import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { isConsentGranted } from "../core/consent";
import type { TasteProfile } from "../core/types";

interface TasteRow {
  user_id: string;
  sweetness: number;
  spiciness: number;
  sourness: number;
  saltiness: number;
  crunchiness: number;
  creaminess: number;
  familiarity_vs_novelty: number;
  portion_preference: "LIGHT" | "REGULAR" | "HEARTY";
  budget_comfort_inr: number;
  preferred_cuisines_json: string;
  preferred_ingredients_json: string;
  disliked_ingredients_json: string;
  declared_json: string;
  inferred_json: string;
  confidence: number;
  version: number;
  updated_at: string;
}

function mapTasteRow(row: TasteRow): TasteProfile {
  return {
    user_id: row.user_id,
    sweetness: Number(row.sweetness),
    spiciness: Number(row.spiciness),
    sourness: Number(row.sourness),
    saltiness: Number(row.saltiness),
    crunchiness: Number(row.crunchiness),
    creaminess: Number(row.creaminess),
    familiarity_vs_novelty: Number(row.familiarity_vs_novelty),
    portion_preference: row.portion_preference || "REGULAR",
    budget_comfort_inr: Number(row.budget_comfort_inr ?? 300),
    preferred_cuisines: JSON.parse(row.preferred_cuisines_json || "[]"),
    preferred_ingredients: JSON.parse(row.preferred_ingredients_json || "[]"),
    disliked_ingredients: JSON.parse(row.disliked_ingredients_json || "[]"),
    declared: JSON.parse(row.declared_json || "{}"),
    inferred: JSON.parse(row.inferred_json || "{}"),
    confidence: Number(row.confidence ?? 0.3),
    version: Number(row.version ?? 1),
    updated_at: row.updated_at,
  };
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}

export async function getTasteProfile(userId: string): Promise<TasteProfile> {
  const db = await ensureDatabaseReady();
  const row = await db.get<TasteRow>(
    "SELECT * FROM user_taste_profiles WHERE user_id = ?",
    [userId]
  );
  if (row) return mapTasteRow(row);

  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO user_taste_profiles (
      user_id, updated_at
    ) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING`,
    [userId, now]
  );
  const created = await db.get<TasteRow>(
    "SELECT * FROM user_taste_profiles WHERE user_id = ?",
    [userId]
  );
  if (created) return mapTasteRow(created);
  return {
    user_id: userId,
    sweetness: 0.45,
    spiciness: 0.55,
    sourness: 0.4,
    saltiness: 0.5,
    crunchiness: 0.5,
    creaminess: 0.5,
    familiarity_vs_novelty: 0.35,
    portion_preference: "REGULAR",
    budget_comfort_inr: 300,
    preferred_cuisines: [],
    preferred_ingredients: [],
    disliked_ingredients: [],
    declared: {},
    inferred: {},
    confidence: 0.3,
    version: 1,
    updated_at: now,
  };
}

export interface UpdateTasteInput {
  sweetness?: number;
  spiciness?: number;
  sourness?: number;
  saltiness?: number;
  crunchiness?: number;
  creaminess?: number;
  familiarity_vs_novelty?: number;
  portion_preference?: "LIGHT" | "REGULAR" | "HEARTY";
  budget_comfort_inr?: number;
  preferred_cuisines?: string[];
  preferred_ingredients?: string[];
  disliked_ingredients?: string[];
  source_type?: "EXPLICIT" | "INFERRED";
  source_ref?: string;
}

export async function updateTasteProfile(
  userId: string,
  input: UpdateTasteInput
): Promise<TasteProfile> {
  const sourceType = input.source_type || "EXPLICIT";
  if (sourceType === "INFERRED" && !(await isConsentGranted(userId, "taste_learning"))) {
    return getTasteProfile(userId);
  }

  const db = await ensureDatabaseReady();
  const cur = await getTasteProfile(userId);
  const now = new Date().toISOString();

  const next: TasteProfile = {
    ...cur,
    sweetness: input.sweetness !== undefined ? clamp01(input.sweetness) : cur.sweetness,
    spiciness: input.spiciness !== undefined ? clamp01(input.spiciness) : cur.spiciness,
    sourness: input.sourness !== undefined ? clamp01(input.sourness) : cur.sourness,
    saltiness: input.saltiness !== undefined ? clamp01(input.saltiness) : cur.saltiness,
    crunchiness: input.crunchiness !== undefined ? clamp01(input.crunchiness) : cur.crunchiness,
    creaminess: input.creaminess !== undefined ? clamp01(input.creaminess) : cur.creaminess,
    familiarity_vs_novelty:
      input.familiarity_vs_novelty !== undefined
        ? clamp01(input.familiarity_vs_novelty)
        : cur.familiarity_vs_novelty,
    portion_preference: input.portion_preference || cur.portion_preference,
    budget_comfort_inr:
      input.budget_comfort_inr !== undefined
        ? Math.max(50, Math.round(input.budget_comfort_inr))
        : cur.budget_comfort_inr,
    preferred_cuisines: input.preferred_cuisines ?? cur.preferred_cuisines,
    preferred_ingredients: input.preferred_ingredients ?? cur.preferred_ingredients,
    disliked_ingredients: input.disliked_ingredients ?? cur.disliked_ingredients,
    declared:
      sourceType === "EXPLICIT"
        ? { ...cur.declared, last_updated: now, cuisines: input.preferred_cuisines ?? cur.preferred_cuisines }
        : cur.declared,
    inferred:
      sourceType === "INFERRED"
        ? { ...cur.inferred, last_updated: now, last_ref: input.source_ref || "feedback" }
        : cur.inferred,
    confidence:
      sourceType === "EXPLICIT"
        ? Math.min(1, Number((cur.confidence + 0.15).toFixed(2)))
        : Math.min(0.95, Number((cur.confidence + 0.05).toFixed(2))),
    version: cur.version + 1,
    updated_at: now,
  };

  await db.run(
    `UPDATE user_taste_profiles SET
      sweetness = ?, spiciness = ?, sourness = ?, saltiness = ?,
      crunchiness = ?, creaminess = ?, familiarity_vs_novelty = ?,
      portion_preference = ?, budget_comfort_inr = ?,
      preferred_cuisines_json = ?, preferred_ingredients_json = ?,
      disliked_ingredients_json = ?, declared_json = ?, inferred_json = ?,
      confidence = ?, version = ?, updated_at = ?
     WHERE user_id = ?`,
    [
      next.sweetness,
      next.spiciness,
      next.sourness,
      next.saltiness,
      next.crunchiness,
      next.creaminess,
      next.familiarity_vs_novelty,
      next.portion_preference,
      next.budget_comfort_inr,
      JSON.stringify(next.preferred_cuisines),
      JSON.stringify(next.preferred_ingredients),
      JSON.stringify(next.disliked_ingredients),
      JSON.stringify(next.declared),
      JSON.stringify(next.inferred),
      next.confidence,
      next.version,
      next.updated_at,
      userId,
    ]
  );

  await db.run(
    `INSERT INTO taste_preference_evidence (
      id, user_id, dimension, source_type, source_ref, delta, confidence, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `tev_${crypto.randomUUID().slice(0, 10)}`,
      userId,
      sourceType === "EXPLICIT" ? "profile_update" : "adaptive_signal",
      sourceType,
      input.source_ref || "user_action",
      0.1,
      next.confidence,
      now,
    ]
  );

  return next;
}

export async function resetTasteProfile(userId: string): Promise<TasteProfile> {
  const db = await ensureDatabaseReady();
  await db.run("DELETE FROM taste_preference_evidence WHERE user_id = ?", [userId]);
  await db.run("DELETE FROM user_taste_profiles WHERE user_id = ?", [userId]);
  return getTasteProfile(userId);
}

export async function listTasteEvidence(userId: string, limit = 20) {
  const db = await ensureDatabaseReady();
  return db.all<{
    id: string;
    dimension: string;
    source_type: string;
    source_ref: string;
    delta: number;
    confidence: number;
    created_at: string;
  }>(
    "SELECT id, dimension, source_type, source_ref, delta, confidence, created_at FROM taste_preference_evidence WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    [userId, limit]
  );
}

/**
 * Computes soft taste compatibility score [0..1] for a candidate dish.
 * Never overrides mandatory diet/allergen restrictions.
 */
export function scoreTasteCompatibility(
  taste: TasteProfile,
  dish: {
    name: string;
    category: string;
    spice_level?: string;
    price_inr: number;
    description?: string;
  }
): { score: number; reasons: string[] } {
  let score = 0.55;
  const reasons: string[] = [];
  const hay = `${dish.name} ${dish.category} ${dish.description || ""}`.toLowerCase();

  // Disliked ingredients soft penalty
  for (const dislike of taste.disliked_ingredients) {
    if (dislike && hay.includes(dislike.toLowerCase())) {
      score -= 0.3;
      reasons.push(`Contains disliked ingredient (${dislike})`);
    }
  }

  // Preferred cuisines & ingredients boost
  for (const cuisine of taste.preferred_cuisines) {
    if (cuisine && hay.includes(cuisine.toLowerCase())) {
      score += 0.15;
      reasons.push(`Matches preferred cuisine (${cuisine})`);
      break;
    }
  }
  for (const ing of taste.preferred_ingredients) {
    if (ing && hay.includes(ing.toLowerCase())) {
      score += 0.1;
      reasons.push(`Includes preferred ingredient (${ing})`);
      break;
    }
  }

  // Spice alignment
  const dishSpice =
    dish.spice_level === "EXTRA_HOT" || dish.spice_level === "HIGH"
      ? 0.85
      : dish.spice_level === "MEDIUM"
        ? 0.55
        : 0.25;
  const spiceDiff = Math.abs(taste.spiciness - dishSpice);
  score += (0.25 - spiceDiff * 0.3);
  if (spiceDiff <= 0.25) reasons.push("Matches spice profile");

  // Budget comfort alignment
  if (dish.price_inr <= taste.budget_comfort_inr) {
    score += 0.1;
    reasons.push(`Within comfort budget (₹${taste.budget_comfort_inr})`);
  }

  return { score: clamp01(score), reasons };
}

