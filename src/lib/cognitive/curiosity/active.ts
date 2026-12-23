import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { getTasteProfile, updateTasteProfile } from "../taste-twin";

export interface PreferenceQuestion {
  id: string;
  dimension: string;
  question_text: string;
  options: string[];
  info_gain_score: number;
  status: "PENDING" | "ANSWERED" | "SKIPPED" | "DISMISSED";
  answer_value: string | null;
}

/**
 * GenieCuriosity (Active Knowledge Acquisition):
 * Identifies high-value gaps in user soft preferences and asks at most one concise question.
 * Never interrupts checkout and never re-asks dismissed questions.
 */
export async function getNextPreferenceQuestion(userId: string): Promise<PreferenceQuestion | null> {
  const db = await ensureDatabaseReady();
  const existing = await db.all<{
    id: string; dimension: string; question_text: string; options_json: string;
    info_gain_score: number; status: PreferenceQuestion["status"]; answer_value: string | null;
  }>("SELECT * FROM preference_questions WHERE user_id = ?", [userId]);

  const answeredOrDismissed = new Set(existing.map((e) => e.dimension));
  const pending = existing.find((e) => e.status === "PENDING");
  if (pending) {
    return {
      id: pending.id,
      dimension: pending.dimension,
      question_text: pending.question_text,
      options: JSON.parse(pending.options_json || "[]"),
      info_gain_score: Number(pending.info_gain_score),
      status: pending.status,
      answer_value: pending.answer_value,
    };
  }

  const taste = await getTasteProfile(userId);
  const candidates: Array<{ dimension: string; text: string; options: string[]; gain: number }> = [];

  if (Math.abs(taste.spiciness - 0.55) < 0.05 && !answeredOrDismissed.has("spiciness")) {
    candidates.push({
      dimension: "spiciness",
      text: "How spicy do you usually enjoy your meals?",
      options: ["Mild", "Medium", "Spicy"],
      gain: 0.85,
    });
  }
  if (taste.preferred_cuisines.length === 0 && !answeredOrDismissed.has("preferred_cuisines")) {
    candidates.push({
      dimension: "preferred_cuisines",
      text: "Which cuisine would you like to see more often?",
      options: ["North Indian", "South Indian", "Biryani", "Chinese"],
      gain: 0.8,
    });
  }
  if (!answeredOrDismissed.has("portion_preference")) {
    candidates.push({
      dimension: "portion_preference",
      text: "What meal size suits you best most days?",
      options: ["Light", "Regular", "Hearty"],
      gain: 0.65,
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.gain - a.gain);
  const pick = candidates[0];
  const id = `pq_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO preference_questions (
      id, user_id, dimension, question_text, options_json, info_gain_score, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
    [id, userId, pick.dimension, pick.text, JSON.stringify(pick.options), pick.gain, now, now]
  );

  return {
    id,
    dimension: pick.dimension,
    question_text: pick.text,
    options: pick.options,
    info_gain_score: pick.gain,
    status: "PENDING",
    answer_value: null,
  };
}

export async function respondToPreferenceQuestion(
  userId: string,
  questionId: string,
  action: "ANSWER" | "SKIP" | "DISMISS",
  answerValue?: string
): Promise<{ updated: boolean }> {
  const db = await ensureDatabaseReady();
  const row = await db.get<{ id: string; dimension: string }>(
    "SELECT id, dimension FROM preference_questions WHERE id = ? AND user_id = ?",
    [questionId, userId]
  );
  if (!row) return { updated: false };

  const status = action === "ANSWER" ? "ANSWERED" : action === "SKIP" ? "SKIPPED" : "DISMISSED";
  await db.run(
    "UPDATE preference_questions SET status = ?, answer_value = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    [status, answerValue ?? null, new Date().toISOString(), questionId, userId]
  );

  if (action === "ANSWER" && answerValue) {
    if (row.dimension === "spiciness") {
      const val = answerValue === "Spicy" ? 0.85 : answerValue === "Mild" ? 0.25 : 0.55;
      await updateTasteProfile(userId, { spiciness: val, source_type: "EXPLICIT", source_ref: questionId });
    } else if (row.dimension === "preferred_cuisines") {
      await updateTasteProfile(userId, { preferred_cuisines: [answerValue], source_type: "EXPLICIT", source_ref: questionId });
    } else if (row.dimension === "portion_preference") {
      const p = answerValue.toUpperCase() as "LIGHT" | "REGULAR" | "HEARTY";
      await updateTasteProfile(userId, { portion_preference: p, source_type: "EXPLICIT", source_ref: questionId });
    }
  }
  return { updated: true };
}
