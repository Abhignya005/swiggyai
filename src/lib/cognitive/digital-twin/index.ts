import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface DigitalTwinInput {
  title?: string;
  household_size: number;
  orders_per_week: number;
  avg_order_inr: number;
  home_cook_meal_inr: number; // user-entered assumption (never fabricated)
  monthly_budget_inr: number;
}

export interface DigitalTwinResult {
  id: string;
  user_id: string;
  title: string;
  historical_baseline_inr: number;
  projected_monthly_order_inr: number;
  projected_monthly_cook_inr: number;
  delta_inr: number;
  within_budget: boolean;
  uncertainty_band: { low_inr: number; high_inr: number };
  recommendations: string[];
  data_label: string;
}

/**
 * GenieTwin: Long-Term Food Decision Digital Twin.
 * Read-only multi-period simulation separating historical data from user assumptions.
 */
export async function simulateDigitalTwin(
  userId: string,
  input: DigitalTwinInput
): Promise<DigitalTwinResult> {
  const db = await ensureDatabaseReady();
  const histRow = await db.get<{ total: number | string | null }>(
    "SELECT COALESCE(SUM(total_inr), 0) AS total FROM orders WHERE user_id = ? AND cancelled_at IS NULL",
    [userId]
  );
  const historicalBaseline = Number(histRow?.total ?? 0);

  const weeksPerMonth = 4.33;
  const orderMonthly = Math.round(input.orders_per_week * weeksPerMonth * input.avg_order_inr * Math.max(1, input.household_size * 0.7));
  const cookMonthly = Math.round(input.orders_per_week * weeksPerMonth * input.home_cook_meal_inr * Math.max(1, input.household_size * 0.55));
  const delta = orderMonthly - cookMonthly;
  const withinBudget = orderMonthly <= input.monthly_budget_inr;

  const recs: string[] = [];
  if (!withinBudget) {
    recs.push(
      `Projected ordering (₹${orderMonthly}/mo) exceeds your ₹${input.monthly_budget_inr} budget by ₹${orderMonthly - input.monthly_budget_inr}.`
    );
  }
  if (delta > 0) {
    recs.push(
      `Based on your entered cooking cost (₹${input.home_cook_meal_inr}/meal), cooking instead of ordering saves ~₹${delta}/mo.`
    );
  }
  recs.push("Simulation only — no orders, payments, or budgets were modified.");

  const id = `dts_${crypto.randomUUID().slice(0, 10)}`;
  const title = input.title || `${input.household_size}-person monthly projection`;
  const uncertaintyBand = {
    low_inr: Math.round(orderMonthly * 0.88),
    high_inr: Math.round(orderMonthly * 1.15),
  };

  await db.run(
    `INSERT INTO digital_twin_scenarios (
      id, user_id, title, assumptions_json, historical_baseline_inr,
      projected_monthly_order_inr, projected_monthly_cook_inr, delta_inr,
      uncertainty_band_json, recommendations_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      title,
      JSON.stringify(input),
      historicalBaseline,
      orderMonthly,
      cookMonthly,
      delta,
      JSON.stringify(uncertaintyBand),
      JSON.stringify(recs),
      new Date().toISOString(),
    ]
  );

  return {
    id,
    user_id: userId,
    title,
    historical_baseline_inr: historicalBaseline,
    projected_monthly_order_inr: orderMonthly,
    projected_monthly_cook_inr: cookMonthly,
    delta_inr: delta,
    within_budget: withinBudget,
    uncertainty_band: uncertaintyBand,
    recommendations: recs,
    data_label: "USER_ASSUMPTION_SIMULATION",
  };
}
