import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface RankingPolicyWeights {
  taste: number;
  budget: number;
  time: number;
  context: number;
  nutrition: number;
  evidence: number;
}

export async function createCandidateRankingPolicy(
  versionLabel: string,
  weights: RankingPolicyWeights,
  evalMetrics: { satisfaction_gain?: number; constraint_violations: number }
): Promise<{ created: boolean; id?: string; error?: string }> {
  // HARD SAFETY INVARIANT: never accept any candidate with constraint violations > 0
  if (evalMetrics.constraint_violations > 0) {
    return { created: false, error: "POLICY_REJECTED_CONSTRAINT_VIOLATIONS" };
  }
  const sum = Object.values(weights).reduce((s, v) => s + v, 0);
  if (Math.abs(sum - 1) > 0.05) {
    return { created: false, error: "WEIGHTS_MUST_SUM_TO_ONE" };
  }

  const db = await ensureDatabaseReady();
  const id = `rpol_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO ranking_policy_versions (
      id, version_label, weights_json, eval_metrics_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'CANDIDATE', ?, ?)
    ON CONFLICT (version_label) DO NOTHING`,
    [id, versionLabel, JSON.stringify(weights), JSON.stringify(evalMetrics), now, now]
  );
  return { created: true, id };
}

/**
 * Controlled promotion: ALWAYS requires explicit admin approver ID (no auto-promotion).
 */
export async function promoteRankingPolicy(
  policyId: string,
  approverAdminId: string
): Promise<{ promoted: boolean }> {
  if (!approverAdminId) return { promoted: false };
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  await db.run("UPDATE ranking_policy_versions SET status = 'ARCHIVED', updated_at = ? WHERE status = 'ACTIVE'", [now]);
  const res = await db.run(
    "UPDATE ranking_policy_versions SET status = 'ACTIVE', approved_by = ?, updated_at = ? WHERE id = ?",
    [approverAdminId, now, policyId]
  );
  return { promoted: res.changes > 0 };
}

export async function rollbackRankingPolicy(policyId: string): Promise<{ rolled_back: boolean }> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    "UPDATE ranking_policy_versions SET status = 'ROLLED_BACK', updated_at = ? WHERE id = ?",
    [new Date().toISOString(), policyId]
  );
  return { rolled_back: res.changes > 0 };
}
