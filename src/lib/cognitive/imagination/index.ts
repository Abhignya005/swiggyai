import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { addToCart, getWeatherCondition, viewCart } from "../../commerce/kernel";
import { optimizeMealBudget } from "../../commerce/budget-optimizer";
import { hybridSearchDishes } from "../../rag/hybrid";
import type { UserProfile } from "../../types";
import type { SimulationScenario } from "../core/types";

interface ScenarioRow {
  id: string;
  user_id: string;
  title: string;
  base_cart_hash: string;
  modifications_json: string;
  constraints_json: string;
  candidates_json: string;
  trade_offs_json: string;
  feasible: number;
  expires_at: string;
  created_at: string;
}

function mapScenario(row: ScenarioRow): SimulationScenario {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    base_cart_hash: row.base_cart_hash,
    modifications: JSON.parse(row.modifications_json || "{}"),
    constraints: JSON.parse(row.constraints_json || "{}"),
    candidates: JSON.parse(row.candidates_json || "[]"),
    trade_offs: JSON.parse(row.trade_offs_json || "[]"),
    feasible: Boolean(row.feasible),
    expires_at: row.expires_at,
    created_at: row.created_at,
  };
}

/**
 * GenieImagine: Read-only Counterfactual Meal Intelligence.
 * Never mutates cart, orders, payments, or user restrictions.
 */
export async function simulateWhatIfScenario(
  user: UserProfile,
  input: {
    title?: string;
    budget_inr: number;
    people_count?: number;
    cuisine_or_query?: string;
    high_protein?: boolean;
    exclude_restaurant_id?: string;
  }
): Promise<SimulationScenario> {
  const db = await ensureDatabaseReady();
  const cart = await viewCart(user, "rest");
  const weather = await getWeatherCondition();
  const people = Math.max(1, Math.min(12, input.people_count ?? 1));
  const query = [
    input.cuisine_or_query || "",
    input.high_protein ? "protein paneer dal tofu" : "",
  ]
    .join(" ")
    .trim();

  const rag = await hybridSearchDishes(user, {
    query: query || "meal",
    city: user.default_city,
    max_price_inr: input.budget_inr,
    open_only: true,
    limit: 50,
    weather_condition: weather,
  });

  const filtered = rag.results.filter(
    (r) => !input.exclude_restaurant_id || r.restaurant_id !== input.exclude_restaurant_id
  );

  const opt = optimizeMealBudget({
    candidates: filtered.map((r) => ({
      id: r.dish_id,
      restaurant_id: r.restaurant_id,
      restaurant_name: r.restaurant_name,
      name: r.name,
      category: r.category,
      price_inr: r.price_inr,
      diet_tag: r.diet_tag,
      is_bestseller: r.reason_codes.includes("BESTSELLER"),
    })),
    budget_inr: input.budget_inr,
    people_count: people,
    weather_condition: weather,
  });

  const candidates = opt.best ? [opt.best, ...opt.alternatives] : [];
  const tradeOffs: string[] = [];
  if (opt.best) {
    const totalInr = opt.best.total_paise / 100;
    const remInr = opt.best.remaining_budget_paise / 100;
    tradeOffs.push(
      `Simulated total ₹${totalInr.toFixed(2)} for ${people} person(s), leaving ₹${remInr.toFixed(2)}.`
    );
    if (cart.item_count > 0) {
      const diff = totalInr - cart.pricing.total_inr;
      tradeOffs.push(
        diff >= 0
          ? `₹${diff.toFixed(2)} more than your current cart (₹${cart.pricing.total_inr}).`
          : `Saves ₹${Math.abs(diff).toFixed(2)} compared to your current cart (₹${cart.pricing.total_inr}).`
      );
    }
    tradeOffs.push(
      `Hard constraints preserved: ${user.diet_preference}${user.allergens.length ? ` (no ${user.allergens.join(", ")})` : ""}.`
    );
  } else {
    tradeOffs.push(opt.reason || `No safe combination fits ₹${input.budget_inr} for ${people} person(s).`);
  }

  const now = new Date();
  const id = `sim_${crypto.randomUUID().slice(0, 10)}`;
  const expiresAt = new Date(now.getTime() + 30 * 60_000).toISOString();
  const title =
    input.title ||
    `What if: ₹${input.budget_inr} for ${people} (${query || "best match"})`;

  await db.run(
    `INSERT INTO simulation_scenarios (
      id, user_id, title, base_cart_hash, modifications_json, constraints_json,
      candidates_json, trade_offs_json, feasible, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      user.id,
      title,
      cart.cart_hash || "",
      JSON.stringify(input),
      JSON.stringify({
        diet: user.diet_preference,
        allergens: user.allergens,
        city: user.default_city,
      }),
      JSON.stringify(candidates),
      JSON.stringify(tradeOffs),
      opt.feasible ? 1 : 0,
      expiresAt,
      now.toISOString(),
    ]
  );

  const row = await db.get<ScenarioRow>(
    "SELECT * FROM simulation_scenarios WHERE id = ? AND user_id = ?",
    [id, user.id]
  );
  return mapScenario(row!);
}

export async function listUserScenarios(userId: string, limit = 10): Promise<SimulationScenario[]> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<ScenarioRow>(
    "SELECT * FROM simulation_scenarios WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    [userId, limit]
  );
  return rows.map(mapScenario);
}

/**
 * Explicit Apply Scenario action:
 * Revalidates expiration, live DB availability, and kernel diet/allergen firewall.
 * Invalidates stale checkout leases automatically via addToCart.
 */
export async function applySimulationScenario(
  user: UserProfile,
  scenarioId: string
): Promise<{ applied: boolean; cart?: unknown; error?: string }> {
  const db = await ensureDatabaseReady();
  const row = await db.get<ScenarioRow>(
    "SELECT * FROM simulation_scenarios WHERE id = ? AND user_id = ?",
    [scenarioId, user.id]
  );
  if (!row) return { applied: false, error: "SCENARIO_NOT_FOUND" };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { applied: false, error: "SCENARIO_EXPIRED" };
  }

  const scenario = mapScenario(row);
  const best = scenario.candidates[0] as
    | { items?: Array<{ dish_id: string; quantity: number }> }
    | undefined;
  if (!scenario.feasible || !best?.items?.length) {
    return { applied: false, error: "SCENARIO_INFEASIBLE" };
  }

  let latestCart: unknown = null;
  for (let i = 0; i < best.items.length; i++) {
    const item = best.items[i];
    latestCart = await addToCart(
      user,
      {
        dish_id: item.dish_id,
        quantity: item.quantity,
        replace_cart: i === 0,
      },
      "rest"
    );
  }
  return { applied: true, cart: latestCart };
}

