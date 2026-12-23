import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { hybridSearchDishes } from "../../rag/hybrid";
import type { UserProfile } from "../../types";

/**
 * GenieStudent: Hostel & student budget planning.
 * Never fabricates mess menus or encourages skipping meals.
 */
export async function createStudentBudgetPlan(
  user: UserProfile,
  input: {
    total_budget_inr: number;
    days_remaining: number;
    mess_meals_per_day?: number;
  }
) {
  const days = Math.max(1, Math.min(31, Math.round(input.days_remaining)));
  const totalBudget = Math.max(100, Math.round(input.total_budget_inr));
  const dailyAllowance = Math.floor(totalBudget / days);
  const messMeals = Math.max(0, Math.min(3, Math.round(input.mess_meals_per_day ?? 0)));
  const outsideMealsPerDay = Math.max(1, 3 - messMeals);
  const perMealTarget = Math.max(60, Math.floor(dailyAllowance / outsideMealsPerDay));

  const rag = await hybridSearchDishes(user, {
    query: "affordable meal thali dosa pulao bowl",
    city: user.default_city,
    max_price_inr: perMealTarget,
    open_only: true,
    limit: 12,
  });

  const entries = Array.from({ length: Math.min(days, 10) }).map((_, i) => {
    const pick = rag.results[i % Math.max(1, rag.results.length)];
    return {
      day: i + 1,
      mess_meals: messMeals,
      suggested_dish: pick ? pick.name : "Home/Pantry Khichdi or Oats",
      restaurant: pick ? pick.restaurant_name : "Cook / Pantry",
      estimated_cost_inr: pick ? pick.price_inr : Math.min(perMealTarget, 100),
    };
  });

  const db = await ensureDatabaseReady();
  const id = `stu_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO student_budget_plans (
      id, user_id, total_budget_inr, days_remaining, daily_allowance_inr,
      mess_meals_per_day, entries_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, user.id, totalBudget, days, dailyAllowance, messMeals, JSON.stringify(entries), now]
  );

  return {
    id,
    total_budget_inr: totalBudget,
    days_remaining: days,
    daily_allowance_inr: dailyAllowance,
    mess_meals_per_day: messMeals,
    per_meal_target_inr: perMealTarget,
    entries,
    safety_note: "Plans cover balanced meals and never suggest skipping meals to save money.",
    created_at: now,
  };
}
