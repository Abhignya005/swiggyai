import { ensureDatabaseReady } from "../db";
import type { CartItemView, UserProfile } from "../types";

export interface SpendingSummary {
  user_id: string;
  monthly_budget_inr: number;
  total_spent_inr: number;
  monthly_spent_inr: number;
  weekly_spent_inr: number;
  daily_spent_inr: number;
  budget_utilization_pct: number;
  order_count: number;
  cancelled_count: number;
  average_order_value_inr: number;
  by_restaurant: Array<{ restaurant_name: string; spent_inr: number; orders: number }>;
  top_dishes: Array<{ name: string; count: number; spent_inr: number }>;
  daily_trend: Array<{ date: string; spent_inr: number; orders: number }>;
  summary_text: string;
}

/**
 * Customer-isolated food spending analytics derived purely from actual order rows.
 * Excludes CANCELLED orders from net expenditure.
 */
export async function getSpendingAnalytics(user: UserProfile): Promise<SpendingSummary> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string;
    restaurant_name: string;
    items_snapshot_json: string;
    total_inr: number;
    status: string;
    placed_at: string;
  }>(
    `SELECT id, restaurant_name, items_snapshot_json, total_inr, status, placed_at
     FROM orders WHERE user_id = ? ORDER BY placed_at DESC`,
    [user.id]
  );

  const nowMs = Date.now();
  const dayMs = 24 * 3600 * 1000;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  let totalSpent = 0;
  let monthlySpent = 0;
  let weeklySpent = 0;
  let dailySpent = 0;
  let activeCount = 0;
  let cancelledCount = 0;

  const restMap = new Map<string, { spent: number; orders: number }>();
  const dishMap = new Map<string, { count: number; spent: number }>();
  const dayMap = new Map<string, { spent: number; orders: number }>();

  for (const r of rows) {
    if (r.status === "CANCELLED") {
      cancelledCount++;
      continue;
    }
    const amt = Number(r.total_inr);
    const placedMs = new Date(r.placed_at).getTime();
    const dateKey = r.placed_at.slice(0, 10);

    activeCount++;
    totalSpent += amt;
    if (placedMs >= monthStart.getTime()) monthlySpent += amt;
    if (nowMs - placedMs <= 7 * dayMs) weeklySpent += amt;
    if (nowMs - placedMs <= dayMs) dailySpent += amt;

    const rm = restMap.get(r.restaurant_name) ?? { spent: 0, orders: 0 };
    rm.spent += amt;
    rm.orders++;
    restMap.set(r.restaurant_name, rm);

    const dm = dayMap.get(dateKey) ?? { spent: 0, orders: 0 };
    dm.spent += amt;
    dm.orders++;
    dayMap.set(dateKey, dm);

    const items = JSON.parse(r.items_snapshot_json || "[]") as CartItemView[];
    for (const item of items) {
      const prev = dishMap.get(item.name) ?? { count: 0, spent: 0 };
      prev.count += item.quantity;
      prev.spent += item.line_total_inr;
      dishMap.set(item.name, prev);
    }
  }

  const budget = Math.max(500, user.monthly_budget_inr || 6000);
  const pct = Number(((monthlySpent / budget) * 100).toFixed(1));
  const aov = activeCount > 0 ? Math.round(totalSpent / activeCount) : 0;

  return {
    user_id: user.id,
    monthly_budget_inr: budget,
    total_spent_inr: totalSpent,
    monthly_spent_inr: monthlySpent,
    weekly_spent_inr: weeklySpent,
    daily_spent_inr: dailySpent,
    budget_utilization_pct: pct,
    order_count: activeCount,
    cancelled_count: cancelledCount,
    average_order_value_inr: aov,
    by_restaurant: Array.from(restMap.entries())
      .map(([restaurant_name, v]) => ({ restaurant_name, spent_inr: v.spent, orders: v.orders }))
      .sort((a, b) => b.spent_inr - a.spent_inr)
      .slice(0, 10),
    top_dishes: Array.from(dishMap.entries())
      .map(([name, v]) => ({ name, count: v.count, spent_inr: v.spent }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    daily_trend: Array.from(dayMap.entries())
      .map(([date, v]) => ({ date, spent_inr: v.spent, orders: v.orders }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    summary_text:
      activeCount === 0
        ? "No completed or active orders yet. Place an order to populate spending analytics."
        : `You have spent ₹${monthlySpent} this month (${pct}% of your ₹${budget} budget) across ${activeCount} order(s), averaging ₹${aov}/order (${cancelledCount} cancelled excluded).`,
  };
}

