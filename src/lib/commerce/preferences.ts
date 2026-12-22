import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";
import type { UserProfile } from "../types";

export type PreferenceType =
  | "CUISINE"
  | "RESTAURANT"
  | "SPICE"
  | "DISLIKE"
  | "BUDGET"
  | "MEAL_TIME"
  | "SETTING";

export interface PreferenceRecord {
  id: string;
  pref_type: PreferenceType;
  pref_key: string;
  pref_value: string;
  source: "EXPLICIT" | "INFERRED";
  confidence: number;
  updated_at: string;
}

export async function listUserPreferences(user: UserProfile): Promise<{
  personalization_enabled: boolean;
  preferences: PreferenceRecord[];
}> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<PreferenceRecord>(
    `SELECT id, pref_type, pref_key, pref_value, source, confidence, updated_at
     FROM user_preferences WHERE user_id = ? ORDER BY updated_at DESC`,
    [user.id]
  );
  const toggle = rows.find(
    (r) => r.pref_type === "SETTING" && r.pref_key === "personalization_enabled"
  );
  return {
    personalization_enabled: toggle ? toggle.pref_value !== "false" : true,
    preferences: rows.filter((r) => !(r.pref_type === "SETTING" && r.pref_key === "personalization_enabled")),
  };
}

export async function upsertUserPreference(
  user: UserProfile,
  input: {
    pref_type: PreferenceType;
    pref_key: string;
    pref_value: string;
    source?: "EXPLICIT" | "INFERRED";
    confidence?: number;
  }
): Promise<PreferenceRecord> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  const id = `pref_${crypto.randomUUID().slice(0, 10)}`;
  const key = input.pref_key.trim().toLowerCase().slice(0, 64);
  const val = input.pref_value.trim().slice(0, 120);
  const source = input.source ?? "EXPLICIT";
  const conf = Math.min(1, Math.max(0, input.confidence ?? (source === "EXPLICIT" ? 1 : 0.7)));

  await db.run(
    `INSERT INTO user_preferences (
      id, user_id, pref_type, pref_key, pref_value, source, confidence, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, pref_type, pref_key) DO UPDATE SET
      pref_value = excluded.pref_value,
      source = excluded.source,
      confidence = excluded.confidence,
      updated_at = excluded.updated_at`,
    [id, user.id, input.pref_type, key, val, source, conf, now, now]
  );

  return {
    id,
    pref_type: input.pref_type,
    pref_key: key,
    pref_value: val,
    source,
    confidence: conf,
    updated_at: now,
  };
}

export async function deleteUserPreference(user: UserProfile, prefId: string): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    `DELETE FROM user_preferences WHERE id = ? AND user_id = ?`,
    [prefId, user.id]
  );
  return res.changes > 0;
}

export async function clearAllUserPreferences(user: UserProfile): Promise<void> {
  const db = await ensureDatabaseReady();
  await db.run(`DELETE FROM user_preferences WHERE user_id = ?`, [user.id]);
  await db.run(`DELETE FROM dish_feedback WHERE user_id = ?`, [user.id]);
}

export async function recordDishFeedback(
  user: UserProfile,
  input: {
    dish_id: string;
    restaurant_id: string;
    rating: number;
    feedback_type: "LIKE" | "DISLIKE" | "ORDER" | "SKIP";
    note?: string;
  }
): Promise<void> {
  const db = await ensureDatabaseReady();
  await db.run(
    `INSERT INTO dish_feedback (
      id, user_id, dish_id, restaurant_id, rating, feedback_type, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `fb_${crypto.randomUUID().slice(0, 10)}`,
      user.id,
      input.dish_id,
      input.restaurant_id,
      Math.max(1, Math.min(5, Math.round(input.rating))),
      input.feedback_type,
      input.note?.slice(0, 200) ?? null,
      new Date().toISOString(),
    ]
  );
}

/**
 * Pure scoring helper strictly subordinate to hard diet/allergen firewall!
 */
export function computePreferenceBoost(
  prefs: PreferenceRecord[],
  dish: { name: string; category: string; spice_level: string; price_inr: number; restaurant_id: string }
): { boost: number; reasons: string[] } {
  let boost = 0;
  const reasons: string[] = [];

  for (const p of prefs) {
    if (p.pref_type === "CUISINE" && dish.category.toLowerCase().includes(p.pref_key)) {
      boost += 18 * p.confidence;
      reasons.push(`MATCHES_PREFERRED_CUISINE_${p.pref_key.toUpperCase()}`);
    } else if (p.pref_type === "RESTAURANT" && dish.restaurant_id === p.pref_value) {
      boost += 22 * p.confidence;
      reasons.push("FAVOURITE_RESTAURANT");
    } else if (p.pref_type === "SPICE" && dish.spice_level.toUpperCase() === p.pref_value.toUpperCase()) {
      boost += 12 * p.confidence;
      reasons.push("MATCHES_SPICE_LEVEL");
    } else if (p.pref_type === "DISLIKE" && dish.name.toLowerCase().includes(p.pref_key)) {
      boost -= 40;
      reasons.push(`CONTAINS_DISLIKED_${p.pref_key.toUpperCase()}`);
    } else if (p.pref_type === "BUDGET" && dish.price_inr <= Number(p.pref_value)) {
      boost += 10;
      reasons.push("WITHIN_TYPICAL_BUDGET");
    }
  }

  return { boost: Math.round(boost), reasons };
}

