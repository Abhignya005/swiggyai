import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { hybridSearchDishes } from "../../rag/hybrid";
import type { UserProfile } from "../../types";

export interface MealPlanEntry {
  day_index: number;
  day_label: string;
  slot: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";
  mode: "ORDER" | "COOK_PANTRY";
  dish_id?: string;
  title: string;
  restaurant_name?: string;
  estimated_inr: number;
  locked: boolean;
}

export interface MealPlanRecord {
  id: string;
  user_id: string;
  plan_type: "DAILY" | "WEEKLY";
  title: string;
  start_date: string;
  days_count: number;
  daily_budget_inr: number;
  people_count: number;
  entries: MealPlanEntry[];
  total_estimated_inr: number;
  shopping_list: string[];
  created_at: string;
  updated_at: string;
}

export async function generateMealPlan(
  user: UserProfile,
  input: {
    plan_type: "DAILY" | "WEEKLY";
    daily_budget_inr: number;
    people_count?: number;
    cuisine_hint?: string;
  }
): Promise<MealPlanRecord> {
  const db = await ensureDatabaseReady();
  const days = input.plan_type === "WEEKLY" ? 7 : 1;
  const people = Math.max(1, Math.min(8, input.people_count ?? 1));
  const perMealCap = Math.max(80, Math.round(input.daily_budget_inr / 3));

  const rag = await hybridSearchDishes(user, {
    query: input.cuisine_hint || "meal thali dosa paneer biryani",
    city: user.default_city,
    max_price_inr: perMealCap,
    open_only: true,
    limit: 30,
  });

  const pool = rag.results;
  const slots: Array<MealPlanEntry["slot"]> = ["BREAKFAST", "LUNCH", "DINNER"];
  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const entries: MealPlanEntry[] = [];
  let totalEst = 0;

  for (let d = 0; d < days; d++) {
    for (let s = 0; s < slots.length; s++) {
      const idx = (d * 3 + s) % Math.max(1, pool.length);
      const dish = pool[idx];
      const cost = dish ? dish.price_inr * people : Math.min(perMealCap, 180);
      totalEst += cost;
      entries.push({
        day_index: d + 1,
        day_label: days === 1 ? "Today" : dayNames[d % 7],
        slot: slots[s],
        mode: dish ? "ORDER" : "COOK_PANTRY",
        dish_id: dish?.dish_id,
        title: dish ? dish.name : "Home Cooked Dal & Rice",
        restaurant_name: dish?.restaurant_name,
        estimated_inr: cost,
        locked: false,
      });
    }
  }

  const now = new Date().toISOString();
  const id = `mpl_${crypto.randomUUID().slice(0, 10)}`;
  const title = `${input.plan_type === "WEEKLY" ? "7-Day" : "Daily"} Safe Plan (₹${input.daily_budget_inr}/day)`;

  await db.run(
    `INSERT INTO meal_plans (
      id, user_id, plan_type, title, start_date, days_count, daily_budget_inr,
      people_count, entries_json, total_estimated_inr, shopping_list_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`,
    [
      id,
      user.id,
      input.plan_type,
      title,
      now.slice(0, 10),
      days,
      input.daily_budget_inr,
      people,
      JSON.stringify(entries),
      totalEst,
      now,
      now,
    ]
  );

  return {
    id,
    user_id: user.id,
    plan_type: input.plan_type,
    title,
    start_date: now.slice(0, 10),
    days_count: days,
    daily_budget_inr: input.daily_budget_inr,
    people_count: people,
    entries,
    total_estimated_inr: totalEst,
    shopping_list: [],
    created_at: now,
    updated_at: now,
  };
}

export async function listMealPlans(userId: string): Promise<MealPlanRecord[]> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string;
    user_id: string;
    plan_type: "DAILY" | "WEEKLY";
    title: string;
    start_date: string;
    days_count: number;
    daily_budget_inr: number;
    people_count: number;
    entries_json: string;
    total_estimated_inr: number;
    shopping_list_json: string;
    created_at: string;
    updated_at: string;
  }>("SELECT * FROM meal_plans WHERE user_id = ? ORDER BY created_at DESC LIMIT 10", [userId]);

  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    plan_type: r.plan_type,
    title: r.title,
    start_date: r.start_date,
    days_count: r.days_count,
    daily_budget_inr: r.daily_budget_inr,
    people_count: r.people_count,
    entries: JSON.parse(r.entries_json || "[]"),
    total_estimated_inr: r.total_estimated_inr,
    shopping_list: JSON.parse(r.shopping_list_json || "[]"),
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export async function toggleMealPlanEntryLock(
  userId: string,
  planId: string,
  dayIndex: number,
  slot: MealPlanEntry["slot"]
): Promise<MealPlanRecord | null> {
  const db = await ensureDatabaseReady();
  const plans = await listMealPlans(userId);
  const plan = plans.find((p) => p.id === planId);
  if (!plan) return null;

  const updatedEntries = plan.entries.map((e) =>
    e.day_index === dayIndex && e.slot === slot ? { ...e, locked: !e.locked } : e
  );
  const now = new Date().toISOString();
  await db.run(
    "UPDATE meal_plans SET entries_json = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    [JSON.stringify(updatedEntries), now, planId, userId]
  );
  return { ...plan, entries: updatedEntries, updated_at: now };
}

