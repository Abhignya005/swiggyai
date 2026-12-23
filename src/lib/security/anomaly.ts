import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";

export interface AnomalyCheckResult {
  flagged: boolean;
  score: number;
  category: string;
  event_id?: string;
}

/**
 * Threshold-based interpretable cognitive anomaly detector.
 * Scores flag unusual activity for admin review; they never auto-ban users.
 */
export async function checkAndRecordAnomaly(input: {
  user_id?: string;
  category: string;
  observed_count: number;
  threshold: number;
  detail: string;
}): Promise<AnomalyCheckResult> {
  const score = Number(Math.min(1, input.observed_count / Math.max(1, input.threshold * 1.5)).toFixed(2));
  if (input.observed_count <= input.threshold) {
    return { flagged: false, score, category: input.category };
  }

  const db = await ensureDatabaseReady();
  const id = `anom_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO anomaly_events (
      id, user_id, category, severity, score, detail, reviewed, false_positive, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`,
    [
      id,
      input.user_id ?? null,
      input.category,
      score >= 0.8 ? "HIGH" : "MEDIUM",
      score,
      input.detail.slice(0, 240),
      new Date().toISOString(),
    ]
  );

  return { flagged: true, score, category: input.category, event_id: id };
}

export async function listAnomalyEvents(limit = 30) {
  const db = await ensureDatabaseReady();
  return db.all("SELECT * FROM anomaly_events ORDER BY created_at DESC LIMIT ?", [limit]);
}
