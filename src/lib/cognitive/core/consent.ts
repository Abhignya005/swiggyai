import { ensureDatabaseReady } from "../../db";
import type { UserConsentSettings } from "./types";

interface ConsentRow {
  user_id: string;
  taste_learning: number;
  episodic_memory: number;
  contextual_recommendations: number;
  weather_context: number;
  location_context: number;
  mood_awareness: number;
  image_retention: number;
  pantry_history: number;
  routine_recognition: number;
  proactive_suggestions: number;
  feedback_learning: number;
  updated_at: string;
}

export type ConsentScope = keyof Omit<UserConsentSettings, "user_id" | "updated_at">;

function mapConsent(row: ConsentRow): UserConsentSettings {
  return {
    user_id: row.user_id,
    taste_learning: Boolean(row.taste_learning),
    episodic_memory: Boolean(row.episodic_memory),
    contextual_recommendations: Boolean(row.contextual_recommendations),
    weather_context: Boolean(row.weather_context),
    location_context: Boolean(row.location_context),
    mood_awareness: Boolean(row.mood_awareness),
    image_retention: Boolean(row.image_retention),
    pantry_history: Boolean(row.pantry_history),
    routine_recognition: Boolean(row.routine_recognition),
    proactive_suggestions: Boolean(row.proactive_suggestions),
    feedback_learning: Boolean(row.feedback_learning),
    updated_at: row.updated_at,
  };
}

export async function getUserConsent(userId: string): Promise<UserConsentSettings> {
  const db = await ensureDatabaseReady();
  const row = await db.get<ConsentRow>(
    "SELECT * FROM user_consent_settings WHERE user_id = ?",
    [userId]
  );
  if (row) return mapConsent(row);

  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO user_consent_settings (
      user_id, taste_learning, episodic_memory, contextual_recommendations,
      weather_context, location_context, mood_awareness, image_retention,
      pantry_history, routine_recognition, proactive_suggestions, feedback_learning, updated_at
    ) VALUES (?, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, ?)
    ON CONFLICT (user_id) DO NOTHING`,
    [userId, now]
  );
  const created = await db.get<ConsentRow>(
    "SELECT * FROM user_consent_settings WHERE user_id = ?",
    [userId]
  );
  if (!created) {
    return {
      user_id: userId,
      taste_learning: true,
      episodic_memory: true,
      contextual_recommendations: true,
      weather_context: true,
      location_context: false,
      mood_awareness: true,
      image_retention: false,
      pantry_history: true,
      routine_recognition: true,
      proactive_suggestions: false,
      feedback_learning: true,
      updated_at: now,
    };
  }
  return mapConsent(created);
}

export async function updateUserConsent(
  userId: string,
  patch: Partial<Omit<UserConsentSettings, "user_id" | "updated_at">>
): Promise<UserConsentSettings> {
  const db = await ensureDatabaseReady();
  const current = await getUserConsent(userId);
  const next: UserConsentSettings = {
    ...current,
    ...patch,
    user_id: userId,
    updated_at: new Date().toISOString(),
  };

  await db.run(
    `UPDATE user_consent_settings SET
      taste_learning = ?, episodic_memory = ?, contextual_recommendations = ?,
      weather_context = ?, location_context = ?, mood_awareness = ?,
      image_retention = ?, pantry_history = ?, routine_recognition = ?,
      proactive_suggestions = ?, feedback_learning = ?, updated_at = ?
     WHERE user_id = ?`,
    [
      next.taste_learning ? 1 : 0,
      next.episodic_memory ? 1 : 0,
      next.contextual_recommendations ? 1 : 0,
      next.weather_context ? 1 : 0,
      next.location_context ? 1 : 0,
      next.mood_awareness ? 1 : 0,
      next.image_retention ? 1 : 0,
      next.pantry_history ? 1 : 0,
      next.routine_recognition ? 1 : 0,
      next.proactive_suggestions ? 1 : 0,
      next.feedback_learning ? 1 : 0,
      next.updated_at,
      userId,
    ]
  );
  return next;
}

export async function isConsentGranted(
  userId: string,
  scope: ConsentScope
): Promise<boolean> {
  const consent = await getUserConsent(userId);
  return Boolean(consent[scope]);
}

