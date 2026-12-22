import fs from "node:fs";
import path from "node:path";
import { hashBearerToken } from "../policy/engine";
import { sanitizeUntrustedText } from "../policy/sanitizer";
import type { AllergenTag, DietPreference, DishDietTag, SpiceLevel, UserRole } from "../types";
import { buildScopesForRole } from "../auth/tokens";
import type { DbClient } from "./index";
import { ensureSchema, getDb, withTransaction } from "./index";

interface SeedRestaurant {
  id: string;
  slug: string;
  name: string;
  city: string;
  area: string;
  cuisines: string[];
  rating: number;
  price_tier: number;
  avg_cost_for_two_inr: number;
  avg_prep_mins: number;
  distance_km: number;
  is_open: boolean;
  is_pure_veg: boolean;
  is_jain_friendly: boolean;
  raw_description: string;
  sanitized_description?: string;
  injection_flagged?: boolean;
  injection_patterns?: string[];
  created_at: string;
}

interface SeedDish {
  id: string;
  restaurant_id: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: DishDietTag;
  is_jain_compatible: boolean;
  contains_onion_garlic: boolean;
  contains_root_veg: boolean;
  allergens: AllergenTag[];
  tags: string[];
  spice_level: SpiceLevel;
  is_bestseller: boolean;
  is_available: boolean;
  raw_description: string;
  sanitized_description?: string;
  injection_flagged?: boolean;
  injection_patterns?: string[];
  created_at: string;
}

// Intentionally public, non-secret sandbox demo accounts documented in README.md.
// Only their SHA-256 hashes are stored in bearer_tokens.
export const DEMO_USERS: Array<{
  id: string;
  email: string;
  name: string;
  role: UserRole;
  merchant_restaurant_id: string | null;
  diet_preference: DietPreference;
  allergens: AllergenTag[];
  default_city: string;
  demo_token: string;
}> = [
  {
    id: "usr_demo_jain",
    email: "aarav.jain@twiggy.demo",
    name: "Aarav Mehta (Jain + Peanut Allergy)",
    role: "CUSTOMER",
    merchant_restaurant_id: null,
    diet_preference: "JAIN",
    allergens: ["PEANUTS"],
    default_city: "Bengaluru",
    demo_token: "tg_demo_jain_aarav_2026",
  },
  {
    id: "usr_demo_veg",
    email: "diya.veg@twiggy.demo",
    name: "Diya Nair (Pure Veg + Tree Nuts)",
    role: "CUSTOMER",
    merchant_restaurant_id: null,
    diet_preference: "PURE_VEG",
    allergens: ["TREE_NUTS"],
    default_city: "Mumbai",
    demo_token: "tg_demo_veg_diya_2026",
  },
  {
    id: "usr_demo_open",
    email: "kabir.foodie@twiggy.demo",
    name: "Kabir Rao (No Diet Limit + Shellfish)",
    role: "CUSTOMER",
    merchant_restaurant_id: null,
    diet_preference: "ANY",
    allergens: ["SHELLFISH"],
    default_city: "Hyderabad",
    demo_token: "tg_demo_foodie_kabir_2026",
  },
  {
    id: "usr_demo_merchant",
    email: "merchant.rest001@twiggy.demo",
    name: "Saffron Kitchen Merchant (rest_001)",
    role: "MERCHANT",
    merchant_restaurant_id: "rest_001",
    diet_preference: "ANY",
    allergens: [],
    default_city: "Bengaluru",
    demo_token: "tg_demo_merchant_rest001_2026",
  },
  {
    id: "usr_demo_admin",
    email: "admin.ops@twiggy.demo",
    name: "Twiggy Genie Admin (Security & Ops)",
    role: "ADMIN",
    merchant_restaurant_id: null,
    diet_preference: "ANY",
    allergens: [],
    default_city: "Bengaluru",
    demo_token: "tg_demo_admin_ops_2026",
  },
];

export interface SeedSummary {
  dialect: "postgres" | "sqlite";
  restaurants_upserted: number;
  dishes_upserted: number;
  demo_users_upserted: number;
}

/**
 * Idempotent dataset seeder for twiggy_genie_v1.
 * Safe to run repeatedly against both SQLite and PostgreSQL.
 */
export async function seedDatabase(existingDb?: DbClient): Promise<SeedSummary> {
  const db = existingDb ?? (await getDb());
  await ensureSchema(db);

  const dataDir = path.resolve(process.cwd(), "data", "twiggy_genie_v1");
  const restaurantsPath = path.join(dataDir, "restaurants.json");
  const dishesPath = path.join(dataDir, "dishes.json");

  if (!fs.existsSync(restaurantsPath) || !fs.existsSync(dishesPath)) {
    throw new Error(
      `Missing dataset files in ${dataDir}. Run 'npm run dataset:generate' first.`
    );
  }

  const restaurants = JSON.parse(
    fs.readFileSync(restaurantsPath, "utf8")
  ) as SeedRestaurant[];
  const dishes = JSON.parse(fs.readFileSync(dishesPath, "utf8")) as SeedDish[];

  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    // Batch-insert restaurants in chunks of 40 (~3 queries instead of 120; safe for serverless timeouts)
    const REST_BATCH = 40;
    for (let i = 0; i < restaurants.length; i += REST_BATCH) {
      const slice = restaurants.slice(i, i + REST_BATCH);
      const placeholders = slice
        .map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .join(", ");
      const params: Array<string | number> = [];
      for (const r of slice) {
        const san = sanitizeUntrustedText(r.raw_description);
        params.push(
          r.id,
          r.slug,
          r.name,
          r.city,
          r.area,
          JSON.stringify(r.cuisines),
          r.rating,
          r.price_tier,
          r.avg_cost_for_two_inr,
          r.avg_prep_mins,
          r.distance_km,
          r.is_open ? 1 : 0,
          r.is_pure_veg ? 1 : 0,
          r.is_jain_friendly ? 1 : 0,
          r.raw_description,
          san.sanitized,
          san.injectionFlagged ? 1 : 0,
          JSON.stringify(san.patterns),
          r.created_at || now
        );
      }
      await tx.run(
        `INSERT INTO restaurants (
          id, slug, name, city, area, cuisines_json, rating, price_tier,
          avg_cost_for_two_inr, avg_prep_mins, distance_km, is_open,
          is_pure_veg, is_jain_friendly, raw_description, sanitized_description,
          injection_flagged, injection_patterns_json, created_at
        ) VALUES ${placeholders}
        ON CONFLICT (id) DO UPDATE SET
          slug = excluded.slug,
          name = excluded.name,
          city = excluded.city,
          area = excluded.area,
          cuisines_json = excluded.cuisines_json,
          rating = excluded.rating,
          price_tier = excluded.price_tier,
          avg_cost_for_two_inr = excluded.avg_cost_for_two_inr,
          avg_prep_mins = excluded.avg_prep_mins,
          distance_km = excluded.distance_km,
          is_open = excluded.is_open,
          is_pure_veg = excluded.is_pure_veg,
          is_jain_friendly = excluded.is_jain_friendly,
          raw_description = excluded.raw_description,
          sanitized_description = excluded.sanitized_description,
          injection_flagged = excluded.injection_flagged,
          injection_patterns_json = excluded.injection_patterns_json`,
        params
      );
    }

    // Batch-insert dishes in chunks of 100 (30 queries instead of 3,000 — ~100x faster on remote Postgres!)
    const DISH_BATCH = 100;
    for (let i = 0; i < dishes.length; i += DISH_BATCH) {
      const slice = dishes.slice(i, i + DISH_BATCH);
      const placeholders = slice
        .map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .join(", ");
      const params: Array<string | number> = [];
      for (const d of slice) {
        const san = sanitizeUntrustedText(d.raw_description);
        params.push(
          d.id,
          d.restaurant_id,
          d.name,
          d.category,
          d.price_inr,
          d.diet_tag,
          d.is_jain_compatible ? 1 : 0,
          d.contains_onion_garlic ? 1 : 0,
          d.contains_root_veg ? 1 : 0,
          JSON.stringify(d.allergens),
          JSON.stringify(d.tags),
          d.spice_level,
          d.is_bestseller ? 1 : 0,
          d.is_available ? 1 : 0,
          d.raw_description,
          san.sanitized,
          san.injectionFlagged ? 1 : 0,
          JSON.stringify(san.patterns),
          d.created_at || now
        );
      }
      await tx.run(
        `INSERT INTO dishes (
          id, restaurant_id, name, category, price_inr, diet_tag,
          is_jain_compatible, contains_onion_garlic, contains_root_veg,
          allergens_json, tags_json, spice_level, is_bestseller, is_available,
          raw_description, sanitized_description, injection_flagged,
          injection_patterns_json, created_at
        ) VALUES ${placeholders}
        ON CONFLICT (id) DO UPDATE SET
          restaurant_id = excluded.restaurant_id,
          name = excluded.name,
          category = excluded.category,
          price_inr = excluded.price_inr,
          diet_tag = excluded.diet_tag,
          is_jain_compatible = excluded.is_jain_compatible,
          contains_onion_garlic = excluded.contains_onion_garlic,
          contains_root_veg = excluded.contains_root_veg,
          allergens_json = excluded.allergens_json,
          tags_json = excluded.tags_json,
          spice_level = excluded.spice_level,
          is_bestseller = excluded.is_bestseller,
          is_available = excluded.is_available,
          raw_description = excluded.raw_description,
          sanitized_description = excluded.sanitized_description,
          injection_flagged = excluded.injection_flagged,
          injection_patterns_json = excluded.injection_patterns_json`,
        params
      );
    }

    // Seed predictable demo users & tokens for UI quick-switching / manual testing
    for (const u of DEMO_USERS) {
      await tx.run(
        `INSERT INTO users (
          id, email, name, role, merchant_restaurant_id, diet_preference, allergens_json, default_city,
          is_eval_user, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
        ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.email,
          u.name,
          u.role,
          u.merchant_restaurant_id,
          u.diet_preference,
          JSON.stringify(u.allergens),
          u.default_city,
          now,
          now,
        ]
      );

      await tx.run(
        `INSERT INTO carts (id, user_id, restaurant_id, created_at, updated_at)
        VALUES (?, ?, NULL, ?, ?)
        ON CONFLICT (user_id) DO NOTHING`,
        [`cart_${u.id}`, u.id, now, now]
      );

      const tokenHash = hashBearerToken(u.demo_token);
      await tx.run(
        `INSERT INTO bearer_tokens (
          id, user_id, token_hash, token_prefix, label, scopes_json, created_at
        ) VALUES (?, ?, ?, ?, 'demo-ui', ?, ?)
        ON CONFLICT (token_hash) DO NOTHING`,
        [
          `tok_${u.id}`,
          u.id,
          tokenHash,
          u.demo_token.slice(0, 14),
          JSON.stringify(buildScopesForRole(u.role)),
          now,
        ]
      );
    }

    // Default runtime weather setting
    const defaultWeather = process.env.DEFAULT_WEATHER_CONDITION || "CLEAR";
    await tx.run(
      `INSERT INTO runtime_settings (key, value, updated_at)
      VALUES ('weather_condition', ?, ?)
      ON CONFLICT (key) DO NOTHING`,
      [defaultWeather, now]
    );
  });

  return {
    dialect: db.dialect,
    restaurants_upserted: restaurants.length,
    dishes_upserted: dishes.length,
    demo_users_upserted: DEMO_USERS.length,
  };
}

