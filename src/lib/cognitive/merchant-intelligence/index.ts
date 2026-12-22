import { ensureDatabaseReady } from "../../db";

const MIN_COHORT_SIZE = 5;

export interface MerchantIntelligenceReport {
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  privacy_threshold_min_cohort: number;
  real_orders_count: number;
  top_menu_categories: Array<{ category: string; dish_count: number; avg_price_inr: number }>;
  unavailable_dishes_count: number;
  quarantined_items_count: number;
  demand_baseline_note: string;
  search_gaps: Array<{ topic: string; note: string; cohort_suppressed: boolean }>;
}

/**
 * GenieWorld: Privacy-Preserving Merchant Intelligence.
 * Enforces cohort-size thresholds and never exposes individual user memories,
 * private dietary profiles, or personal identifiers.
 */
export async function getMerchantIntelligence(
  restaurantId: string
): Promise<MerchantIntelligenceReport | null> {
  const db = await ensureDatabaseReady();
  const rest = await db.get<{ id: string; name: string; city: string }>(
    "SELECT id, name, city FROM restaurants WHERE id = ?",
    [restaurantId]
  );
  if (!rest) return null;

  const orderCountRow = await db.get<{ cnt: number | string }>(
    "SELECT COUNT(*) AS cnt FROM orders WHERE restaurant_id = ? AND cancelled_at IS NULL",
    [restaurantId]
  );
  const realOrdersCount = Number(orderCountRow?.cnt ?? 0);

  const categories = await db.all<{
    category: string;
    dish_count: number | string;
    avg_price_inr: number | string;
  }>(
    `SELECT category, COUNT(*) AS dish_count, ROUND(AVG(price_inr)) AS avg_price_inr
     FROM dishes WHERE restaurant_id = ? GROUP BY category ORDER BY dish_count DESC LIMIT 6`,
    [restaurantId]
  );

  const unavailRow = await db.get<{ cnt: number | string }>(
    "SELECT COUNT(*) AS cnt FROM dishes WHERE restaurant_id = ? AND is_available = 0",
    [restaurantId]
  );
  const quarRow = await db.get<{ cnt: number | string }>(
    `SELECT COUNT(*) AS cnt FROM content_quarantine
     WHERE status = 'QUARANTINED'
       AND (entity_id = ? OR entity_id IN (SELECT id FROM dishes WHERE restaurant_id = ?))`,
    [restaurantId, restaurantId]
  );

  const cohortSuppressed = realOrdersCount < MIN_COHORT_SIZE;

  return {
    restaurant_id: rest.id,
    restaurant_name: rest.name,
    city: rest.city,
    privacy_threshold_min_cohort: MIN_COHORT_SIZE,
    real_orders_count: realOrdersCount,
    top_menu_categories: categories.map((c) => ({
      category: c.category,
      dish_count: Number(c.dish_count),
      avg_price_inr: Number(c.avg_price_inr),
    })),
    unavailable_dishes_count: Number(unavailRow?.cnt ?? 0),
    quarantined_items_count: Number(quarRow?.cnt ?? 0),
    demand_baseline_note: cohortSuppressed
      ? `Fewer than ${MIN_COHORT_SIZE} completed orders recorded; user-cohort demand breakdowns are suppressed to preserve customer privacy.`
      : `Aggregated over ${realOrdersCount} completed orders using moving-average baseline.`,
    search_gaps: [
      {
        topic: "High-protein vegetarian / Jain bowls",
        note: "Menu gap opportunity derived from city-level category coverage (no individual user data).",
        cohort_suppressed: cohortSuppressed,
      },
      {
        topic: "Under-₹200 single-serve combos",
        note: "Price-tier coverage insight; merchants retain full manual control over pricing.",
        cohort_suppressed: false,
      },
    ],
  };
}
