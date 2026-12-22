import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { isConsentGranted } from "../core/consent";

export interface UserRoutine {
  id: string;
  user_id: string;
  routine_type: string;
  label: string;
  day_of_week: string;
  meal_slot: string;
  typical_budget_inr: number;
  preferred_query: string;
  evidence_count: number;
  confidence: number;
  active: boolean;
  updated_at: string;
}

/**
 * GeniePredict: Interpretable routine recognition from consented order history.
 * Never places orders or charges automatically.
 */
export async function detectAndListRoutines(userId: string): Promise<{
  routines: UserRoutine[];
  data_sufficiency: "LOW" | "MODERATE";
  note: string;
}> {
  const granted = await isConsentGranted(userId, "routine_recognition");
  if (!granted) {
    return {
      routines: [],
      data_sufficiency: "LOW",
      note: "Routine recognition is disabled in your consent settings.",
    };
  }

  const db = await ensureDatabaseReady();
  const orders = await db.all<{
    id: string;
    total_inr: number;
    placed_at: string;
    restaurant_name: string;
  }>(
    "SELECT id, total_inr, placed_at, restaurant_name FROM orders WHERE user_id = ? AND cancelled_at IS NULL ORDER BY placed_at DESC LIMIT 30",
    [userId]
  );

  if (orders.length >= 2) {
    const avgBudget = Math.round(
      orders.reduce((s, o) => s + Number(o.total_inr), 0) / orders.length
    );
    const id = `rtn_${userId}_orders`;
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO user_routines (
        id, user_id, routine_type, label, day_of_week, meal_slot,
        typical_budget_inr, preferred_query, evidence_count, confidence, active, updated_at
      ) VALUES (?, ?, 'ORDER_CADENCE', ?, 'ANY', 'DINNER', ?, ?, ?, ?, 1, ?)
      ON CONFLICT (id) DO UPDATE SET
        typical_budget_inr = ?, evidence_count = ?, confidence = ?, updated_at = ?`,
      [
        id,
        userId,
        `Recurring meal order (~₹${avgBudget})`,
        avgBudget,
        orders[0].restaurant_name,
        orders.length,
        Math.min(0.85, Number((0.35 + orders.length * 0.08).toFixed(2))),
        now,
        avgBudget,
        orders.length,
        Math.min(0.85, Number((0.35 + orders.length * 0.08).toFixed(2))),
        now,
      ]
    );
  }

  const rows = await db.all<{
    id: string;
    user_id: string;
    routine_type: string;
    label: string;
    day_of_week: string;
    meal_slot: string;
    typical_budget_inr: number;
    preferred_query: string;
    evidence_count: number;
    confidence: number;
    active: number;
    updated_at: string;
  }>("SELECT * FROM user_routines WHERE user_id = ? ORDER BY evidence_count DESC", [userId]);

  return {
    routines: rows.map((r) => ({ ...r, active: Boolean(r.active) })),
    data_sufficiency: orders.length >= 3 ? "MODERATE" : "LOW",
    note:
      orders.length < 3
        ? "Low historical order count — suggestions are illustrative until 3+ completed orders exist."
        : `Derived from ${orders.length} completed order(s) using frequency & average-budget smoothing.`,
  };
}

export async function createUserRoutineReminder(
  userId: string,
  input: { label: string; day_of_week: string; meal_slot: string; typical_budget_inr: number }
): Promise<UserRoutine> {
  const db = await ensureDatabaseReady();
  const id = `rtn_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO user_routines (
      id, user_id, routine_type, label, day_of_week, meal_slot,
      typical_budget_inr, preferred_query, evidence_count, confidence, active, updated_at
    ) VALUES (?, ?, 'USER_REMINDER', ?, ?, ?, ?, '', 1, 1.0, 1, ?)`,
    [id, userId, input.label, input.day_of_week, input.meal_slot, input.typical_budget_inr, now]
  );
  return {
    id,
    user_id: userId,
    routine_type: "USER_REMINDER",
    label: input.label,
    day_of_week: input.day_of_week,
    meal_slot: input.meal_slot,
    typical_budget_inr: input.typical_budget_inr,
    preferred_query: "",
    evidence_count: 1,
    confidence: 1.0,
    active: true,
    updated_at: now,
  };
}

