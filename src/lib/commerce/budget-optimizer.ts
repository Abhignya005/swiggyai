import { WEATHER_SURGE_INR } from "../policy/engine";
import type { WeatherCondition } from "../types";

export interface OptimizerDishCandidate {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: string;
  is_bestseller: boolean;
  preference_score?: number; // 0..100
}

export interface OptimizedCombo {
  restaurant_id: string;
  restaurant_name: string;
  items: Array<{
    dish_id: string;
    name: string;
    category: string;
    quantity: number;
    unit_price_paise: number;
    line_total_paise: number;
  }>;
  subtotal_paise: number;
  delivery_fee_paise: number;
  taxes_paise: number;
  total_paise: number;
  remaining_budget_paise: number;
  score: number;
  algorithm: "exact_dp_knapsack" | "greedy_heuristic";
  explanation: string[];
}

/**
 * Exact integer-paise bill calculator (zero floating-point rounding drift).
 */
export function calculateBillPaise(
  subtotalPaise: number,
  weatherCondition: WeatherCondition = "CLEAR"
): { subtotal_paise: number; delivery_fee_paise: number; taxes_paise: number; total_paise: number } {
  if (subtotalPaise <= 0) {
    return { subtotal_paise: 0, delivery_fee_paise: 0, taxes_paise: 0, total_paise: 0 };
  }
  const baseDeliveryPaise = subtotalPaise >= 49900 ? 0 : 3900;
  const surgePaise = (WEATHER_SURGE_INR[weatherCondition] ?? 0) * 100;
  const delivery_fee_paise = baseDeliveryPaise + surgePaise;
  const taxes_paise = Math.round(subtotalPaise * 0.05);
  return {
    subtotal_paise: subtotalPaise,
    delivery_fee_paise,
    taxes_paise,
    total_paise: subtotalPaise + delivery_fee_paise + taxes_paise,
  };
}

function dishUtilityScore(dish: OptimizerDishCandidate): number {
  const catLower = dish.category.toLowerCase();
  const base =
    catLower.includes("main") || catLower.includes("biryani") || catLower.includes("bowl")
      ? 45
      : catLower.includes("platter")
        ? 60
        : catLower.includes("starter") || catLower.includes("south")
          ? 30
          : catLower.includes("bread") || catLower.includes("rice")
            ? 24
            : 18;
  const bestBonus = dish.is_bestseller ? 12 : 0;
  const prefBonus = Math.round((dish.preference_score ?? 0) * 0.3);
  return base + bestBonus + prefBonus;
}

/**
 * Integer-paise meal combination optimizer.
 * - Uses bounded 0/1 dynamic programming (step = ₹5 = 500 paise) for exact optimality on small/medium budgets
 * - Switches cleanly to a value-density greedy heuristic for large budgets/catalogs
 * - Never invents discounts, prices, or fees.
 */
export function optimizeMealBudget(input: {
  candidates: OptimizerDishCandidate[];
  budget_inr: number;
  people_count?: number;
  weather_condition?: WeatherCondition;
}): {
  budget_paise: number;
  best: OptimizedCombo | null;
  alternatives: OptimizedCombo[];
  feasible: boolean;
  reason?: string;
} {
  const budgetPaise = Math.max(0, Math.round(input.budget_inr * 100));
  const weather = input.weather_condition ?? "CLEAR";
  const targetItems = Math.max(1, Math.min(8, input.people_count ?? 1));

  if (input.candidates.length === 0 || budgetPaise <= 0) {
    return {
      budget_paise: budgetPaise,
      best: null,
      alternatives: [],
      feasible: false,
      reason: "No safe dishes available within the specified budget.",
    };
  }

  // Group strictly by single restaurant (realistic single-restaurant cart pricing)
  const byRest = new Map<string, OptimizerDishCandidate[]>();
  for (const c of input.candidates) {
    const arr = byRest.get(c.restaurant_id) ?? [];
    arr.push(c);
    byRest.set(c.restaurant_id, arr);
  }

  const combos: OptimizedCombo[] = [];

  for (const [restId, restDishes] of byRest.entries()) {
    const restName = restDishes[0].restaurant_name;
    // Allow at most 2x of the cheapest top 18 dishes for bounded DP speed
    const pool = [...restDishes]
      .filter((d) => d.price_inr * 100 <= budgetPaise)
      .sort((a, b) => dishUtilityScore(b) / b.price_inr - dishUtilityScore(a) / a.price_inr)
      .slice(0, 18);

    if (pool.length === 0) continue;

    // Max subtotal allowed such that subtotal + delivery + 5% GST <= budgetPaise
    const maxSubtotalPaise = Math.floor(budgetPaise / 1.05);
    const stepPaise = 500; // ₹5 granularity (prices in dataset are multiples of ₹5)
    const capacitySteps = Math.floor(maxSubtotalPaise / stepPaise);

    let chosenItems: OptimizerDishCandidate[] = [];
    let algo: "exact_dp_knapsack" | "greedy_heuristic" = "exact_dp_knapsack";

    if (capacitySteps <= 600 && pool.length <= 18) {
      // Exact 0/1 Knapsack DP tracking chosen item indices + variety bonus
      const dp = new Int32Array(capacitySteps + 1).fill(-1);
      const choice: Array<number[]> = Array.from({ length: capacitySteps + 1 }, () => []);
      dp[0] = 0;

      for (let i = 0; i < pool.length; i++) {
        const weight = Math.ceil((pool[i].price_inr * 100) / stepPaise);
        const val = dishUtilityScore(pool[i]);
        for (let w = capacitySteps; w >= weight; w--) {
          if (dp[w - weight] >= 0 && choice[w - weight].length < targetItems + 2) {
            const candidateScore = dp[w - weight] + val;
            if (candidateScore > dp[w]) {
              dp[w] = candidateScore;
              choice[w] = [...choice[w - weight], i];
            }
          }
        }
      }

      // Pick highest-score state whose exact bill (incl. delivery + GST) fits budgetPaise
      let bestScore = -1;
      let bestIdxs: number[] = [];
      for (let w = capacitySteps; w >= 0; w--) {
        if (dp[w] < 0 || choice[w].length === 0) continue;
        const subPaise = choice[w].reduce((s, idx) => s + Math.round(pool[idx].price_inr * 100), 0);
        const bill = calculateBillPaise(subPaise, weather);
        if (bill.total_paise <= budgetPaise && dp[w] > bestScore) {
          bestScore = dp[w];
          bestIdxs = choice[w];
        }
      }
      chosenItems = bestIdxs.map((idx) => pool[idx]);
    } else {
      algo = "greedy_heuristic";
      let runningSub = 0;
      for (const d of pool) {
        const pricePaise = Math.round(d.price_inr * 100);
        const bill = calculateBillPaise(runningSub + pricePaise, weather);
        if (bill.total_paise <= budgetPaise && chosenItems.length < targetItems + 2) {
          chosenItems.push(d);
          runningSub += pricePaise;
        }
      }
    }

    if (chosenItems.length === 0) continue;

    // Aggregate quantities cleanly
    const qtyMap = new Map<string, { dish: OptimizerDishCandidate; qty: number }>();
    for (const d of chosenItems) {
      const existing = qtyMap.get(d.id);
      if (existing) existing.qty++;
      else qtyMap.set(d.id, { dish: d, qty: 1 });
    }

    const items = Array.from(qtyMap.values()).map(({ dish, qty }) => {
      const unitPaise = Math.round(dish.price_inr * 100);
      return {
        dish_id: dish.id,
        name: dish.name,
        category: dish.category,
        quantity: qty,
        unit_price_paise: unitPaise,
        line_total_paise: unitPaise * qty,
      };
    });

    const subtotalPaise = items.reduce((s, i) => s + i.line_total_paise, 0);
    const bill = calculateBillPaise(subtotalPaise, weather);
    if (bill.total_paise > budgetPaise) continue;

    const categoryDiversity = new Set(items.map((i) => i.category)).size;
    const score =
      chosenItems.reduce((s, d) => s + dishUtilityScore(d), 0) + categoryDiversity * 8;

    combos.push({
      restaurant_id: restId,
      restaurant_name: restName,
      items,
      ...bill,
      remaining_budget_paise: budgetPaise - bill.total_paise,
      score,
      algorithm: algo,
      explanation: [
        `Optimized with ${algo === "exact_dp_knapsack" ? "exact integer-paise DP knapsack" : "greedy heuristic"}.`,
        `Total ₹${(bill.total_paise / 100).toFixed(2)} fits within ₹${(budgetPaise / 100).toFixed(2)} (incl. ₹${(bill.delivery_fee_paise / 100).toFixed(0)} delivery + ₹${(bill.taxes_paise / 100).toFixed(2)} GST).`,
        `${items.length} safe dish(es) across ${categoryDiversity} category(ies).`,
      ],
    });
  }

  combos.sort((a, b) => b.score - a.score || a.total_paise - b.total_paise);

  if (combos.length === 0) {
    return {
      budget_paise: budgetPaise,
      best: null,
      alternatives: [],
      feasible: false,
      reason: `No safe single-restaurant meal combination fits ₹${(budgetPaise / 100).toFixed(0)} including delivery and 5% GST.`,
    };
  }

  return {
    budget_paise: budgetPaise,
    best: combos[0],
    alternatives: combos.slice(1, 4),
    feasible: true,
  };
}

