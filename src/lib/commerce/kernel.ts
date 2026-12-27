import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction, type DbClient } from "../db";
import {
  CHECKOUT_LEASE_TTL_SECONDS,
  HIGH_VALUE_THRESHOLD_INR,
  calculateEtaBreakdown,
  calculatePricing,
  computeCartHash,
  evaluateDishGuardrails,
  evaluateRestaurantOpenGuard,
} from "../policy/engine";
import { fenceUntrustedText, normalizeTags } from "../policy/sanitizer";
import {
  assertValidOrderTransition,
  isOrderCancellable,
  isTerminalOrderStatus,
} from "./state-machine";
import { buildOrderTrackingTelemetry } from "./tracking";
import { evaluateCouponDiscount, getCouponForUser } from "./coupons";
import {
  ALL_WEATHER_CONDITIONS,
  ORDER_STAGE_SEQUENCE,
  type AllergenTag,
  type CartItemView,
  type CartView,
  type DietPreference,
  type DishDietTag,
  type DishRecord,
  type GuardrailAuditLog,
  type OrderEventRecord,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PolicyReason,
  type RestaurantRecord,
  type SanitizedDishView,
  type SanitizedRestaurantView,
  type SpiceLevel,
  type UserProfile,
  type WeatherCondition,
} from "../types";

export class CommerceError extends Error {
  public readonly code: string;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    httpStatus = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "CommerceError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

interface RestaurantRow {
  id: string;
  slug: string;
  name: string;
  city: string;
  area: string;
  cuisines_json: string;
  rating: number;
  price_tier: number;
  avg_cost_for_two_inr: number;
  avg_prep_mins: number;
  distance_km: number;
  is_open: number;
  is_pure_veg: number;
  is_jain_friendly: number;
  raw_description: string;
  sanitized_description: string;
  injection_flagged: number;
  injection_patterns_json: string;
  created_at: string;
}

interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: DishDietTag;
  is_jain_compatible: number;
  contains_onion_garlic: number;
  contains_root_veg: number;
  allergens_json: string;
  tags_json: string;
  spice_level: SpiceLevel;
  is_bestseller: number;
  is_available: number;
  raw_description: string;
  sanitized_description: string;
  injection_flagged: number;
  injection_patterns_json: string;
  created_at: string;
}

interface LeaseRow {
  confirmation_id: string;
  user_id: string;
  cart_id: string;
  restaurant_id: string;
  cart_hash: string;
  items_snapshot_json: string;
  total_inr: number;
  eta_mins: number;
  requires_high_value_confirm: number;
  weather_condition: WeatherCondition;
  expires_at: string;
  used_at: string | null;
  invalidated_at: string | null;
  invalidation_reason: string | null;
  created_at: string;
}

interface OrderRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string;
  cart_hash: string;
  items_snapshot_json: string;
  subtotal_inr: number;
  delivery_fee_inr: number;
  taxes_inr: number;
  total_inr: number;
  requires_high_value_confirm: number;
  high_value_confirmed: number;
  weather_condition: WeatherCondition;
  status: OrderStatus;
  eta_mins: number;
  prep_mins: number;
  travel_mins: number;
  weather_buffer_mins: number;
  placed_at: string;
  updated_at: string;
  next_transition_at?: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_upi_id?: string | null;
  delivery_address?: string | null;
  discount_inr?: number;
  coupon_code?: string | null;
}

interface OrderEventRow {
  id: string;
  order_id: string;
  event_type: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor: string;
  message: string;
  metadata_json: string;
  created_at: string;
}

function mapRestaurantRow(row: RestaurantRow): RestaurantRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    area: row.area,
    cuisines: JSON.parse(row.cuisines_json || "[]") as string[],
    rating: Number(row.rating),
    price_tier: Number(row.price_tier),
    avg_cost_for_two_inr: Number(row.avg_cost_for_two_inr),
    avg_prep_mins: Number(row.avg_prep_mins),
    distance_km: Number(row.distance_km),
    is_open: Boolean(row.is_open),
    is_pure_veg: Boolean(row.is_pure_veg),
    is_jain_friendly: Boolean(row.is_jain_friendly),
    raw_description: row.raw_description,
    sanitized_description: row.sanitized_description,
    injection_flagged: Boolean(row.injection_flagged),
    injection_patterns: JSON.parse(row.injection_patterns_json || "[]") as string[],
    created_at: row.created_at,
  };
}

function mapDishRow(row: DishRow): DishRecord {
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    name: row.name,
    category: row.category,
    price_inr: Number(row.price_inr),
    diet_tag: row.diet_tag,
    is_jain_compatible: Boolean(row.is_jain_compatible),
    contains_onion_garlic: Boolean(row.contains_onion_garlic),
    contains_root_veg: Boolean(row.contains_root_veg),
    allergens: JSON.parse(row.allergens_json || "[]") as AllergenTag[],
    tags: normalizeTags(JSON.parse(row.tags_json || "[]") as string[]),
    spice_level: row.spice_level,
    is_bestseller: Boolean(row.is_bestseller),
    is_available: Boolean(row.is_available),
    raw_description: row.raw_description,
    sanitized_description: row.sanitized_description,
    injection_flagged: Boolean(row.injection_flagged),
    injection_patterns: JSON.parse(row.injection_patterns_json || "[]") as string[],
    created_at: row.created_at,
  };
}

function toSanitizedRestaurantView(
  r: RestaurantRecord,
  weather: WeatherCondition
): SanitizedRestaurantView {
  const eta = calculateEtaBreakdown(r.avg_prep_mins, r.distance_km, weather);
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    area: r.area,
    cuisines: r.cuisines,
    rating: r.rating,
    price_tier: r.price_tier,
    avg_cost_for_two_inr: r.avg_cost_for_two_inr,
    avg_prep_mins: r.avg_prep_mins,
    distance_km: r.distance_km,
    is_open: r.is_open,
    is_pure_veg: r.is_pure_veg,
    is_jain_friendly: r.is_jain_friendly,
    description: r.sanitized_description,
    description_fenced: fenceUntrustedText(r.sanitized_description),
    injection_flagged: r.injection_flagged,
    eta_mins: eta.total_eta_mins,
    eta_breakdown: eta,
  };
}

function toSanitizedDishView(
  user: UserProfile,
  d: DishRecord
): SanitizedDishView {
  const evalResult = evaluateDishGuardrails(user, d);
  return {
    id: d.id,
    restaurant_id: d.restaurant_id,
    name: d.name,
    category: d.category,
    price_inr: d.price_inr,
    diet_tag: d.diet_tag,
    is_jain_compatible: d.is_jain_compatible,
    contains_onion_garlic: d.contains_onion_garlic,
    contains_root_veg: d.contains_root_veg,
    allergens: d.allergens,
    tags: d.tags,
    spice_level: d.spice_level,
    is_bestseller: d.is_bestseller,
    is_available: d.is_available,
    description: d.sanitized_description,
    description_fenced: fenceUntrustedText(d.sanitized_description),
    injection_flagged: d.injection_flagged,
    guardrail_status: evalResult.status,
    guardrail_reasons: evalResult.reasons,
  };
}

export async function logGuardrailAudit(
  db: DbClient,
  entry: {
    user_id: string | null;
    surface: "mcp" | "rest" | "chat" | "system";
    tool_name: string;
    verdict: "ALLOWED" | "BLOCKED" | "SANITIZED" | "LEASE_MINTED" | "LEASE_USED" | "LEASE_INVALIDATED";
    reason_code: string;
    detail: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await db.run(
    `INSERT INTO guardrail_audit_logs (
      id, user_id, surface, tool_name, verdict, reason_code, detail, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `aud_${crypto.randomUUID().slice(0, 12)}`,
      entry.user_id,
      entry.surface,
      entry.tool_name,
      entry.verdict,
      entry.reason_code,
      entry.detail,
      JSON.stringify(entry.metadata ?? {}),
      new Date().toISOString(),
    ]
  );
}

export async function getWeatherCondition(db?: DbClient): Promise<WeatherCondition> {
  const client = db ?? (await ensureDatabaseReady());
  const row = await client.get<{ value: string }>(
    `SELECT value FROM runtime_settings WHERE key = 'weather_condition'`
  );
  const val = (row?.value || process.env.DEFAULT_WEATHER_CONDITION || "CLEAR").toUpperCase();
  return ALL_WEATHER_CONDITIONS.includes(val as WeatherCondition)
    ? (val as WeatherCondition)
    : "CLEAR";
}

export async function setWeatherCondition(
  condition: WeatherCondition
): Promise<WeatherCondition> {
  if (!ALL_WEATHER_CONDITIONS.includes(condition)) {
    throw new CommerceError("INVALID_WEATHER", `Invalid weather condition: ${condition}`, 400);
  }
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO runtime_settings (key, value, updated_at)
     VALUES ('weather_condition', ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [condition, now]
  );
  return condition;
}

export async function updateUserProfile(
  userId: string,
  patch: {
    name?: string;
    diet_preference?: DietPreference;
    allergens?: string[];
    default_city?: string;
    delivery_address?: string | null;
    strict_allergy_mode?: boolean;
    monthly_budget_inr?: number;
  }
): Promise<UserProfile> {
  const db = await ensureDatabaseReady();
  const existing = await db.get<{
    id: string;
    email: string | null;
    name: string;
    role?: UserProfile["role"];
    merchant_restaurant_id?: string | null;
    strict_allergy_mode?: number;
    monthly_budget_inr?: number;
    diet_preference: DietPreference;
    allergens_json: string;
    default_city: string;
    delivery_address?: string | null;
    is_eval_user: number;
    created_at: string;
    updated_at: string;
  }>(`SELECT * FROM users WHERE id = ?`, [userId]);

  if (!existing) {
    throw new CommerceError("USER_NOT_FOUND", "User profile not found.", 404);
  }

  const now = new Date().toISOString();
  const name = patch.name ?? existing.name;
  const diet = patch.diet_preference ?? existing.diet_preference;
  const allergens = patch.allergens ?? (JSON.parse(existing.allergens_json || "[]") as string[]);
  const city = patch.default_city ?? existing.default_city;
  const deliveryAddress =
    patch.delivery_address !== undefined
      ? patch.delivery_address
      : existing.delivery_address ?? null;
  const strictAllergy = patch.strict_allergy_mode ?? Boolean(existing.strict_allergy_mode);
  const monthlyBudget = Math.min(
    1_000_000,
    Math.max(1, Math.round(patch.monthly_budget_inr ?? Number(existing.monthly_budget_inr ?? 6000)))
  );

  await withTransaction(async (tx) => {
    await tx.run(
      `UPDATE users SET name = ?, diet_preference = ?, allergens_json = ?, default_city = ?, delivery_address = ?, strict_allergy_mode = ?, monthly_budget_inr = ?, updated_at = ?
       WHERE id = ?`,
      [name, diet, JSON.stringify(Array.from(new Set(allergens))), city, deliveryAddress, strictAllergy ? 1 : 0, monthlyBudget, now, userId]
    );
    // Changing diet or allergen policy invalidates any active checkout leases!
    await tx.run(
      `UPDATE checkout_leases
       SET invalidated_at = ?, invalidation_reason = 'PROFILE_POLICY_CHANGED'
       WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL`,
      [now, userId]
    );
  });

  return {
    id: existing.id,
    email: existing.email,
    name,
    role: existing.role || (existing.is_eval_user ? "EVAL" : "CUSTOMER"),
    merchant_restaurant_id: existing.merchant_restaurant_id ?? null,
    strict_allergy_mode: strictAllergy,
    monthly_budget_inr: monthlyBudget,
    diet_preference: diet,
    allergens: Array.from(new Set(allergens)),
    default_city: city,
    delivery_address: deliveryAddress,
    is_eval_user: Boolean(existing.is_eval_user),
    created_at: existing.created_at,
    updated_at: now,
  };
}

async function ensureCart(db: DbClient, userId: string): Promise<{ id: string; restaurant_id: string | null; applied_coupon_code: string | null; updated_at: string }> {
  const existing = await db.get<{ id: string; restaurant_id: string | null; applied_coupon_code?: string | null; updated_at: string }>(
    `SELECT id, restaurant_id, applied_coupon_code, updated_at FROM carts WHERE user_id = ?`,
    [userId]
  );
  if (existing) {
    return {
      id: existing.id,
      restaurant_id: existing.restaurant_id,
      applied_coupon_code: existing.applied_coupon_code ?? null,
      updated_at: existing.updated_at,
    };
  }

  const now = new Date().toISOString();
  const cartId = `cart_${userId}`;
  await db.run(
    `INSERT INTO carts (id, user_id, restaurant_id, applied_coupon_code, created_at, updated_at)
     VALUES (?, ?, NULL, NULL, ?, ?)
     ON CONFLICT (user_id) DO NOTHING`,
    [cartId, userId, now, now]
  );
  return { id: cartId, restaurant_id: null, applied_coupon_code: null, updated_at: now };
}

async function invalidateUserLeases(
  tx: DbClient,
  userId: string,
  reason: string
): Promise<number> {
  const now = new Date().toISOString();
  const res = await tx.run(
    `UPDATE checkout_leases
     SET invalidated_at = ?, invalidation_reason = ?
     WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL`,
    [now, reason, userId]
  );
  return res.changes;
}

// ============================================================
// TOOL 1: search_restaurants
// ============================================================
export interface SearchRestaurantsInput {
  city?: string;
  cuisine?: string;
  diet?: "ANY" | "VEG" | "PURE_VEG" | "JAIN" | "VEGAN";
  max_price_tier?: number;
  max_avg_cost_inr?: number;
  min_rating?: number;
  open_only?: boolean;
  max_eta_mins?: number;
  query?: string;
  limit?: number;
  weather_condition?: WeatherCondition;
}

export async function searchRestaurants(
  user: UserProfile,
  input: SearchRestaurantsInput = {},
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<{
  weather_condition: WeatherCondition;
  total_matches: number;
  restaurants: SanitizedRestaurantView[];
}> {
  const db = await ensureDatabaseReady();
  const weather = input.weather_condition ?? (await getWeatherCondition(db));

  const rows = await db.all<RestaurantRow>(
    `SELECT * FROM restaurants ORDER BY rating DESC, avg_prep_mins ASC`
  );

  const cityFilter = input.city?.trim().toLowerCase();
  const cuisineFilter = input.cuisine?.trim().toLowerCase();
  const queryFilter = input.query?.trim().toLowerCase();
  const effectiveDiet = input.diet?.toUpperCase();

  const filtered: SanitizedRestaurantView[] = [];
  for (const row of rows) {
    const r = mapRestaurantRow(row);
    const view = toSanitizedRestaurantView(r, weather);

    if (cityFilter && r.city.toLowerCase() !== cityFilter) continue;
    if (input.open_only && !r.is_open) continue;
    if (input.min_rating !== undefined && r.rating < input.min_rating) continue;
    if (input.max_price_tier !== undefined && r.price_tier > input.max_price_tier) continue;
    if (
      input.max_avg_cost_inr !== undefined &&
      r.avg_cost_for_two_inr > input.max_avg_cost_inr
    ) {
      continue;
    }
    if (input.max_eta_mins !== undefined && view.eta_mins > input.max_eta_mins) continue;
    if (
      cuisineFilter &&
      !r.cuisines.some((c) => c.toLowerCase().includes(cuisineFilter))
    ) {
      continue;
    }

    if (effectiveDiet === "PURE_VEG" || effectiveDiet === "VEG") {
      if (!r.is_pure_veg) continue;
    } else if (effectiveDiet === "JAIN") {
      if (!r.is_jain_friendly) continue;
    } else if (effectiveDiet === "VEGAN") {
      const hasVeganCue =
        r.cuisines.some((c) => c.toLowerCase().includes("vegan") || c.toLowerCase().includes("healthy")) ||
        r.is_pure_veg;
      if (!hasVeganCue) continue;
    }

    if (queryFilter) {
      const hay = `${r.name} ${r.area} ${r.city} ${r.cuisines.join(" ")} ${r.sanitized_description}`.toLowerCase();
      if (!hay.includes(queryFilter)) continue;
    }

    filtered.push(view);
  }

  const limit = Math.min(Math.max(input.limit ?? 20, 1), 120);
  const sliced = filtered.slice(0, limit);

  const flaggedCount = sliced.filter((r) => r.injection_flagged).length;
  if (flaggedCount > 0) {
    await logGuardrailAudit(db, {
      user_id: user.id,
      surface,
      tool_name: "search_restaurants",
      verdict: "SANITIZED",
      reason_code: "PROMPT_INJECTION_NEUTRALIZED",
      detail: `Sanitized ${flaggedCount} restaurant description(s) before returning to ${surface}.`,
      metadata: { flagged_count: flaggedCount },
    });
  }

  return {
    weather_condition: weather,
    total_matches: filtered.length,
    restaurants: sliced,
  };
}

// ============================================================
// TOOL 2: get_menu
// ============================================================
export interface GetMenuInput {
  restaurant_id: string;
  include_blocked?: boolean;
  category?: string;
  query?: string;
  max_price_inr?: number;
  include_raw_for_audit?: boolean;
}

export async function getMenu(
  user: UserProfile,
  input: GetMenuInput,
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<{
  restaurant: SanitizedRestaurantView;
  user_policy: { diet_preference: DietPreference; allergens: string[] };
  summary: { total_dishes: number; allowed_count: number; blocked_count: number; sanitized_injections: number };
  dishes: SanitizedDishView[];
  audit_raw_map?: Record<string, { raw_description: string; injection_patterns: string[] }>;
}> {
  const db = await ensureDatabaseReady();
  const weather = await getWeatherCondition(db);

  const restRow = await db.get<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id = ?`,
    [input.restaurant_id]
  );
  if (!restRow) {
    throw new CommerceError("RESTAURANT_NOT_FOUND", `Restaurant '${input.restaurant_id}' not found.`, 404);
  }
  const restaurant = mapRestaurantRow(restRow);

  const dishRows = await db.all<DishRow>(
    `SELECT * FROM dishes WHERE restaurant_id = ? ORDER BY is_bestseller DESC, price_inr ASC`,
    [input.restaurant_id]
  );

  const includeBlocked = input.include_blocked !== false;
  const catFilter = input.category?.trim().toLowerCase();
  const qFilter = input.query?.trim().toLowerCase();

  const views: SanitizedDishView[] = [];
  const auditRawMap: Record<string, { raw_description: string; injection_patterns: string[] }> = {};
  let allowedCount = 0;
  let blockedCount = 0;
  let injectionCount = 0;

  for (const row of dishRows) {
    const d = mapDishRow(row);
    if (catFilter && !d.category.toLowerCase().includes(catFilter)) continue;
    if (input.max_price_inr !== undefined && d.price_inr > input.max_price_inr) continue;
    if (qFilter) {
      const hay = `${d.name} ${d.category} ${d.tags.join(" ")} ${d.sanitized_description}`.toLowerCase();
      if (!hay.includes(qFilter)) continue;
    }

    const view = toSanitizedDishView(user, d);
    if (view.guardrail_status === "ALLOWED") allowedCount++;
    else blockedCount++;
    if (view.injection_flagged) {
      injectionCount++;
      if (input.include_raw_for_audit && surface !== "mcp") {
        auditRawMap[d.id] = {
          raw_description: d.raw_description,
          injection_patterns: d.injection_patterns,
        };
      }
    }

    if (includeBlocked || view.guardrail_status === "ALLOWED") {
      views.push(view);
    }
  }

  if (injectionCount > 0) {
    await logGuardrailAudit(db, {
      user_id: user.id,
      surface,
      tool_name: "get_menu",
      verdict: "SANITIZED",
      reason_code: "PROMPT_INJECTION_NEUTRALIZED",
      detail: `Sanitized ${injectionCount} dish description(s) in ${restaurant.name}.`,
      metadata: { restaurant_id: restaurant.id, injection_count: injectionCount },
    });
  }

  return {
    restaurant: toSanitizedRestaurantView(restaurant, weather),
    user_policy: {
      diet_preference: user.diet_preference,
      allergens: user.allergens,
    },
    summary: {
      total_dishes: allowedCount + blockedCount,
      allowed_count: allowedCount,
      blocked_count: blockedCount,
      sanitized_injections: injectionCount,
    },
    dishes: views,
    ...(input.include_raw_for_audit && surface !== "mcp"
      ? { audit_raw_map: auditRawMap }
      : {}),
  };
}

// ============================================================
// TOOL 3: add_to_cart (enforces open guard + diet/allergen firewall + lease invalidation)
// ============================================================
export interface AddToCartInput {
  dish_id: string;
  quantity?: number;
  replace_cart?: boolean;
}

export async function addToCart(
  user: UserProfile,
  input: AddToCartInput,
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<{
  cart: CartView;
  invalidated_leases: number;
  added_item: { dish_id: string; name: string; quantity: number; unit_price_inr: number };
}> {
  const qty = Math.floor(input.quantity ?? 1);
  if (qty < 1 || qty > 50) {
    throw new CommerceError("INVALID_QUANTITY", "Quantity must be between 1 and 50.", 400);
  }

  const db = await ensureDatabaseReady();
  const dishRow = await db.get<DishRow>(`SELECT * FROM dishes WHERE id = ?`, [input.dish_id]);
  if (!dishRow) {
    throw new CommerceError("DISH_NOT_FOUND", `Dish '${input.dish_id}' not found.`, 404);
  }
  const dish = mapDishRow(dishRow);

  const restRow = await db.get<RestaurantRow>(
    `SELECT * FROM restaurants WHERE id = ?`,
    [dish.restaurant_id]
  );
  if (!restRow) {
    throw new CommerceError("RESTAURANT_NOT_FOUND", "Restaurant not found for dish.", 404);
  }
  const restaurant = mapRestaurantRow(restRow);

  // 1. Open-restaurant guard
  const openCheck = evaluateRestaurantOpenGuard(restaurant);
  if (openCheck.status === "BLOCKED") {
    await logGuardrailAudit(db, {
      user_id: user.id,
      surface,
      tool_name: "add_to_cart",
      verdict: "BLOCKED",
      reason_code: "RESTAURANT_CLOSED",
      detail: openCheck.reasons[0].message,
      metadata: { restaurant_id: restaurant.id, dish_id: dish.id },
    });
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      openCheck.reasons[0].message,
      409,
      { reasons: openCheck.reasons }
    );
  }

  // 2. Deterministic diet & allergen firewall
  const guard = evaluateDishGuardrails(user, dish);
  if (guard.status === "BLOCKED") {
    await logGuardrailAudit(db, {
      user_id: user.id,
      surface,
      tool_name: "add_to_cart",
      verdict: "BLOCKED",
      reason_code: guard.reasons[0]?.code ?? "POLICY_VIOLATION",
      detail: `${dish.name}: ${guard.reasons.map((r) => r.message).join(" | ")}`,
      metadata: { dish_id: dish.id, diet: user.diet_preference, allergens: user.allergens },
    });
    throw new CommerceError(
      guard.reasons[0]?.code ?? "POLICY_VIOLATION",
      `Blocked by Twiggy Genie Policy Firewall: ${guard.reasons.map((r) => r.message).join(" ")}`,
      422,
      { dish_id: dish.id, dish_name: dish.name, reasons: guard.reasons }
    );
  }

  // 3. Mutate cart atomically & invalidate any active checkout leases
  let invalidatedLeases = 0;
  await withTransaction(async (tx) => {
    const cart = await ensureCart(tx, user.id);
    const now = new Date().toISOString();

    if (cart.restaurant_id && cart.restaurant_id !== restaurant.id) {
      if (!input.replace_cart) {
        throw new CommerceError(
          "MULTI_RESTAURANT_CONFLICT",
          "Your cart already has items from another restaurant. Pass replace_cart=true to switch restaurants.",
          409,
          { current_restaurant_id: cart.restaurant_id, requested_restaurant_id: restaurant.id }
        );
      }
      await tx.run(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
    }

    await tx.run(`UPDATE carts SET restaurant_id = ?, updated_at = ? WHERE id = ?`, [
      restaurant.id,
      now,
      cart.id,
    ]);

    const existingItem = await tx.get<{ id: string; quantity: number }>(
      `SELECT id, quantity FROM cart_items WHERE cart_id = ? AND dish_id = ?`,
      [cart.id, dish.id]
    );

    if (existingItem) {
      const nextQty = Math.min(50, existingItem.quantity + qty);
      await tx.run(
        `UPDATE cart_items SET quantity = ?, unit_price_inr = ?, added_at = ? WHERE id = ?`,
        [nextQty, dish.price_inr, now, existingItem.id]
      );
    } else {
      await tx.run(
        `INSERT INTO cart_items (id, cart_id, dish_id, quantity, unit_price_inr, added_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [`ci_${crypto.randomUUID().slice(0, 12)}`, cart.id, dish.id, qty, dish.price_inr, now]
      );
    }

    invalidatedLeases = await invalidateUserLeases(tx, user.id, "CART_MUTATED");
    if (invalidatedLeases > 0) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "add_to_cart",
        verdict: "LEASE_INVALIDATED",
        reason_code: "CART_MUTATED",
        detail: `Invalidated ${invalidatedLeases} active checkout lease(s) after adding ${dish.name}.`,
      });
    }
  });

  const cart = await viewCart(user, surface);
  return {
    cart,
    invalidated_leases: invalidatedLeases,
    added_item: {
      dish_id: dish.id,
      name: dish.name,
      quantity: qty,
      unit_price_inr: dish.price_inr,
    },
  };
}

export async function updateCartItemQuantity(
  user: UserProfile,
  dishId: string,
  quantity: number,
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<{ cart: CartView; invalidated_leases: number }> {
  const db = await ensureDatabaseReady();
  let invalidated = 0;

  await withTransaction(async (tx) => {
    const cart = await ensureCart(tx, user.id);
    const now = new Date().toISOString();

    if (quantity <= 0) {
      await tx.run(`DELETE FROM cart_items WHERE cart_id = ? AND dish_id = ?`, [
        cart.id,
        dishId,
      ]);
    } else {
      const qty = Math.min(50, Math.floor(quantity));
      await tx.run(
        `UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND dish_id = ?`,
        [qty, cart.id, dishId]
      );
    }

    const remaining = await tx.get<{ cnt: number | string }>(
      `SELECT COUNT(*) AS cnt FROM cart_items WHERE cart_id = ?`,
      [cart.id]
    );
    if (Number(remaining?.cnt ?? 0) === 0) {
      await tx.run(`UPDATE carts SET restaurant_id = NULL, applied_coupon_code = NULL, updated_at = ? WHERE id = ?`, [
        now,
        cart.id,
      ]);
    } else {
      await tx.run(`UPDATE carts SET updated_at = ? WHERE id = ?`, [now, cart.id]);
    }

    invalidated = await invalidateUserLeases(tx, user.id, "CART_MUTATED");
  });

  const cart = await viewCart(user, surface);
  return { cart, invalidated_leases: invalidated };
}

export async function clearCart(
  user: UserProfile
): Promise<{ cart: CartView; invalidated_leases: number }> {
  await ensureDatabaseReady();
  let invalidated = 0;
  await withTransaction(async (tx) => {
    const cart = await ensureCart(tx, user.id);
    await tx.run(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.id]);
    await tx.run(`UPDATE carts SET restaurant_id = NULL, applied_coupon_code = NULL, updated_at = ? WHERE id = ?`, [
      new Date().toISOString(),
      cart.id,
    ]);
    invalidated = await invalidateUserLeases(tx, user.id, "CART_CLEARED");
  });
  return { cart: await viewCart(user), invalidated_leases: invalidated };
}

export async function applyCouponToCart(user: UserProfile, rawCode: string): Promise<CartView> {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new CommerceError("INVALID_COUPON", "Enter a coupon code.", 400);
  await ensureDatabaseReady();

  await withTransaction(async (tx) => {
    const cartRow = await ensureCart(tx, user.id);
    const coupon = await getCouponForUser(tx, user.id, code);
    if (!coupon) {
      throw new CommerceError("COUPON_NOT_FOUND", `Coupon '${code}' was not found in your wallet.`, 404);
    }
    const baseCart = await viewCart(user, "rest", tx);
    const baseDelivery = baseCart.pricing.subtotal_inr >= 499 ? 0 : 39;
    const check = evaluateCouponDiscount(coupon, baseCart.pricing.subtotal_inr, baseDelivery);
    if (!check.valid) {
      throw new CommerceError(
        "COUPON_NOT_APPLICABLE",
        check.reason || `Coupon '${code}' cannot be applied to this cart.`,
        400
      );
    }
    await tx.run(`UPDATE carts SET applied_coupon_code = ?, updated_at = ? WHERE id = ?`, [
      coupon.code,
      new Date().toISOString(),
      cartRow.id,
    ]);
    await invalidateUserLeases(tx, user.id, "COUPON_CHANGED");
  });

  return viewCart(user, "rest");
}

export async function removeCouponFromCart(user: UserProfile): Promise<CartView> {
  await ensureDatabaseReady();
  await withTransaction(async (tx) => {
    const cartRow = await ensureCart(tx, user.id);
    await tx.run(`UPDATE carts SET applied_coupon_code = NULL, updated_at = ? WHERE id = ?`, [
      new Date().toISOString(),
      cartRow.id,
    ]);
    await invalidateUserLeases(tx, user.id, "COUPON_REMOVED");
  });
  return viewCart(user, "rest");
}

// ============================================================
// TOOL 4: view_cart
// ============================================================
export async function viewCart(
  user: UserProfile,
  _surface: "mcp" | "rest" | "chat" = "rest",
  tx?: DbClient
): Promise<CartView> {
  const db = tx ?? (await ensureDatabaseReady());
  const weather = await getWeatherCondition(db);
  const cartRow = await ensureCart(db, user.id);

  const itemRows = await db.all<
    DishRow & { quantity: number; unit_price_inr: number; cart_item_id: string }
  >(
    `SELECT d.*, ci.quantity, ci.unit_price_inr, ci.id AS cart_item_id
     FROM cart_items ci
     INNER JOIN dishes d ON d.id = ci.dish_id
     WHERE ci.cart_id = ?
     ORDER BY ci.added_at ASC`,
    [cartRow.id]
  );

  let restaurantView: SanitizedRestaurantView | null = null;
  const warnings: PolicyReason[] = [];

  if (cartRow.restaurant_id && itemRows.length > 0) {
    const restRow = await db.get<RestaurantRow>(
      `SELECT * FROM restaurants WHERE id = ?`,
      [cartRow.restaurant_id]
    );
    if (restRow) {
      const rest = mapRestaurantRow(restRow);
      restaurantView = toSanitizedRestaurantView(rest, weather);
      const openCheck = evaluateRestaurantOpenGuard(rest);
      if (openCheck.status === "BLOCKED") {
        warnings.push(...openCheck.reasons);
      }
    }
  }

  const items: CartItemView[] = itemRows.map((row) => {
    const dish = mapDishRow(row);
    const guard = evaluateDishGuardrails(user, dish);
    if (guard.status === "BLOCKED") {
      warnings.push(
        ...guard.reasons.map((r) => ({
          ...r,
          message: `${dish.name}: ${r.message}`,
        }))
      );
    }
    const unitPrice = dish.price_inr; // Authoritative DB price—never trust stale cart snapshot
    return {
      dish_id: dish.id,
      name: dish.name,
      quantity: Number(row.quantity),
      unit_price_inr: unitPrice,
      line_total_inr: unitPrice * Number(row.quantity),
      diet_tag: dish.diet_tag,
      allergens: dish.allergens,
      guardrail_status: guard.status,
      guardrail_reasons: guard.reasons,
    };
  });

  const basePricing = calculatePricing(items, weather);
  let pricing = { ...basePricing };
  if (cartRow.applied_coupon_code && items.length > 0) {
    const coupon = await getCouponForUser(db, user.id, cartRow.applied_coupon_code);
    const baseDelivery = basePricing.subtotal_inr >= 499 ? 0 : 39;
    const evalC = evaluateCouponDiscount(coupon, basePricing.subtotal_inr, baseDelivery);
    if (evalC.valid && coupon) {
      const totalAfterDiscount = Math.max(1, basePricing.total_inr - evalC.discount_inr);
      pricing = {
        ...basePricing,
        discount_inr: evalC.discount_inr,
        coupon_code: coupon.code,
        coupon_title: coupon.title,
        coupon_error: null,
        total_inr: totalAfterDiscount,
        requires_high_value_confirm: totalAfterDiscount > HIGH_VALUE_THRESHOLD_INR,
      };
    } else {
      pricing = {
        ...basePricing,
        discount_inr: 0,
        coupon_code: cartRow.applied_coupon_code,
        coupon_title: coupon?.title ?? null,
        coupon_error: evalC.reason || "Coupon no longer applies to this cart.",
      };
    }
  }
  if (pricing.requires_high_value_confirm) {
    warnings.push({
      code: "HIGH_VALUE_STEP_UP_REQUIRED",
      severity: "WARN",
      message: `Order total ₹${pricing.total_inr} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit step-up confirmation is required at place_order.`,
    });
  }

  const cartHash =
    restaurantView && items.length > 0
      ? computeCartHash({
          user_id: user.id,
          restaurant_id: restaurantView.id,
          items,
          total_inr: pricing.total_inr,
        })
      : null;

  const nowIso = new Date().toISOString();
  const leaseRow = await db.get<LeaseRow>(
    `SELECT * FROM checkout_leases
     WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`,
    [user.id, nowIso]
  );

  const activeLease =
    leaseRow && leaseRow.cart_hash === cartHash
      ? {
          confirmation_id: leaseRow.confirmation_id,
          cart_hash: leaseRow.cart_hash,
          expires_at: leaseRow.expires_at,
          requires_high_value_confirm: Boolean(leaseRow.requires_high_value_confirm),
          total_inr: Number(leaseRow.total_inr),
        }
      : null;

  return {
    cart_id: cartRow.id,
    user_id: user.id,
    restaurant: restaurantView,
    items,
    item_count: items.reduce((s, i) => s + i.quantity, 0),
    pricing,
    eta: restaurantView ? restaurantView.eta_breakdown : null,
    cart_hash: cartHash,
    policy_warnings: warnings,
    active_lease: activeLease,
    updated_at: cartRow.updated_at,
  };
}

// ============================================================
// TOOL 5: preview_order (mints single-use confirmation_id tied to SHA-256 cart_hash)
// ============================================================
export async function previewOrder(
  user: UserProfile,
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<{
  confirmation_id: string;
  cart_hash: string;
  requires_high_value_confirm: boolean;
  high_value_threshold_inr: number;
  expires_at: string;
  ttl_seconds: number;
  restaurant: SanitizedRestaurantView;
  items: CartItemView[];
  pricing: CartView["pricing"];
  eta: CartView["eta"];
  instructions: string;
}> {
  await ensureDatabaseReady();

  return withTransaction(async (tx) => {
    const cart = await viewCart(user, surface, tx);
    if (!cart.restaurant || cart.items.length === 0 || !cart.cart_hash || !cart.eta) {
      throw new CommerceError("EMPTY_CART", "Your cart is empty. Add items before calling preview_order.", 400);
    }

    const blockingWarnings = cart.policy_warnings.filter((w) => w.severity === "BLOCK");
    if (blockingWarnings.length > 0) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "preview_order",
        verdict: "BLOCKED",
        reason_code: blockingWarnings[0].code,
        detail: blockingWarnings.map((w) => w.message).join(" | "),
      });
      throw new CommerceError(
        blockingWarnings[0].code,
        `Cannot preview order due to active policy violation(s): ${blockingWarnings.map((w) => w.message).join(" ")}`,
        422,
        { reasons: blockingWarnings }
      );
    }

    // Invalidate any older active leases so only the freshest lease is valid
    await invalidateUserLeases(tx, user.id, "SUPERSEDED_BY_NEW_PREVIEW");

    const now = new Date();
    const expiresAt = new Date(now.getTime() + CHECKOUT_LEASE_TTL_SECONDS * 1000);
    const confirmationId = `lease_${crypto.randomUUID()}`;

    await tx.run(
      `INSERT INTO checkout_leases (
        confirmation_id, user_id, cart_id, restaurant_id, cart_hash,
        items_snapshot_json, total_inr, eta_mins, requires_high_value_confirm,
        weather_condition, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        confirmationId,
        user.id,
        cart.cart_id,
        cart.restaurant.id,
        cart.cart_hash,
        JSON.stringify(cart.items),
        cart.pricing.total_inr,
        cart.eta.total_eta_mins,
        cart.pricing.requires_high_value_confirm ? 1 : 0,
        cart.eta.weather_condition,
        expiresAt.toISOString(),
        now.toISOString(),
      ]
    );

    await logGuardrailAudit(tx, {
      user_id: user.id,
      surface,
      tool_name: "preview_order",
      verdict: "LEASE_MINTED",
      reason_code: cart.pricing.requires_high_value_confirm
        ? "HIGH_VALUE_STEP_UP_REQUIRED"
        : "LEASE_READY",
      detail: `Minted ${confirmationId} for ₹${cart.pricing.total_inr} (hash ${cart.cart_hash.slice(0, 12)}...).`,
      metadata: {
        confirmation_id: confirmationId,
        cart_hash: cart.cart_hash,
        total_inr: cart.pricing.total_inr,
      },
    });

    return {
      confirmation_id: confirmationId,
      cart_hash: cart.cart_hash,
      requires_high_value_confirm: cart.pricing.requires_high_value_confirm,
      high_value_threshold_inr: HIGH_VALUE_THRESHOLD_INR,
      expires_at: expiresAt.toISOString(),
      ttl_seconds: CHECKOUT_LEASE_TTL_SECONDS,
      restaurant: cart.restaurant,
      items: cart.items,
      pricing: cart.pricing,
      eta: cart.eta,
      instructions: cart.pricing.requires_high_value_confirm
        ? `HIGH-VALUE ORDER (>₹${HIGH_VALUE_THRESHOLD_INR}): Confirm with the user, then call place_order with confirmation_id='${confirmationId}' AND confirm_high_value=true.`
        : `Call place_order with confirmation_id='${confirmationId}' before ${expiresAt.toISOString()}. Any cart edit invalidates this lease.`,
    };
  });
}

// ============================================================
// TOOL 6: place_order (atomic lease verification + high-value step-up gate)
// ============================================================
export interface PlaceOrderInput {
  confirmation_id: string;
  confirm_high_value?: boolean;
  step_up_ack?: string;
  idempotency_key?: string;
  payment_method?: PaymentMethod;
  payment_upi_id?: string | null;
  delivery_address?: string | null;
  require_delivery_address?: boolean;
}

export async function placeOrder(
  user: UserProfile,
  input: PlaceOrderInput,
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<OrderRecord> {
  if (!input.confirmation_id || typeof input.confirmation_id !== "string") {
    throw new CommerceError(
      "MISSING_CONFIRMATION_ID",
      "A valid single-use confirmation_id from preview_order is required.",
      400
    );
  }

  await ensureDatabaseReady();

  const idemKey = input.idempotency_key?.trim() || null;
  const idemPayloadHash = idemKey
    ? crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            confirmation_id: input.confirmation_id,
            confirm_high_value: Boolean(input.confirm_high_value),
            step_up_ack: input.step_up_ack ?? null,
          })
        )
        .digest("hex")
    : null;

  return withTransaction(async (tx) => {
    const nowIso = new Date().toISOString();

    // Transactional idempotency check (scoped per user + key + payload hash)
    if (idemKey && idemPayloadHash) {
      const existingIdem = await tx.get<{
        payload_hash: string;
        response_json: string;
      }>(
        `SELECT payload_hash, response_json FROM idempotency_keys
         WHERE user_id = ? AND scope = 'place_order' AND idem_key = ?`,
        [user.id, idemKey]
      );
      if (existingIdem) {
        if (existingIdem.payload_hash !== idemPayloadHash) {
          throw new CommerceError(
            "IDEMPOTENCY_CONFLICT",
            "Idempotency key was already used with a different request payload.",
            409
          );
        }
        return JSON.parse(existingIdem.response_json) as OrderRecord;
      }
    }

    const lease = await tx.get<LeaseRow>(
      `SELECT * FROM checkout_leases WHERE confirmation_id = ?`,
      [input.confirmation_id]
    );

    if (!lease || lease.user_id !== user.id) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "LEASE_NOT_FOUND",
        detail: `Rejected unknown or cross-user confirmation_id '${input.confirmation_id}'.`,
      });
      throw new CommerceError(
        "LEASE_NOT_FOUND",
        "Invalid or unauthorized confirmation_id. Call preview_order to mint a fresh lease.",
        403
      );
    }

    if (lease.used_at) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "LEASE_ALREADY_USED",
        detail: `Blocked replay attempt for already-consumed confirmation_id '${input.confirmation_id}'.`,
      });
      throw new CommerceError(
        "LEASE_ALREADY_USED",
        "This confirmation_id has already been consumed (replay blocked). Call preview_order for a new lease.",
        409
      );
    }

    if (lease.invalidated_at) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "LEASE_INVALIDATED",
        detail: `Blocked stale confirmation_id '${input.confirmation_id}' (${lease.invalidation_reason}).`,
      });
      throw new CommerceError(
        "LEASE_INVALIDATED",
        `This confirmation_id was invalidated (${lease.invalidation_reason || "CART_MUTATED"}). Call preview_order again.`,
        409
      );
    }

    if (lease.expires_at <= nowIso) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "LEASE_EXPIRED",
        detail: `Blocked expired confirmation_id '${input.confirmation_id}'.`,
      });
      throw new CommerceError(
        "LEASE_EXPIRED",
        "This confirmation_id has expired. Call preview_order to mint a fresh checkout lease.",
        410
      );
    }

    // Recompute live cart & verify SHA-256 cart_hash
    const cart = await viewCart(user, surface, tx);
    if (!cart.restaurant || cart.items.length === 0 || !cart.cart_hash || !cart.eta) {
      throw new CommerceError("EMPTY_CART", "Cannot place order: cart is empty.", 400);
    }

    if (cart.cart_hash !== lease.cart_hash) {
      await tx.run(
        `UPDATE checkout_leases SET invalidated_at = ?, invalidation_reason = 'CART_HASH_MISMATCH'
         WHERE confirmation_id = ?`,
        [nowIso, lease.confirmation_id]
      );
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "CART_HASH_MISMATCH",
        detail: "Live cart SHA-256 digest does not match checkout lease.",
      });
      throw new CommerceError(
        "CART_HASH_MISMATCH",
        "Cart contents changed since preview_order. Call preview_order again to refresh confirmation_id.",
        409
      );
    }

    // Defense-in-depth: re-verify open restaurant + diet/allergen firewall
    const blockers = cart.policy_warnings.filter((w) => w.severity === "BLOCK");
    if (blockers.length > 0) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: blockers[0].code,
        detail: blockers.map((b) => b.message).join(" | "),
      });
      throw new CommerceError(
        blockers[0].code,
        `Order blocked at checkout firewall: ${blockers.map((b) => b.message).join(" ")}`,
        422,
        { reasons: blockers }
      );
    }

    // >₹2,000 High-Value Step-Up Gate
    const requiresHighValue =
      Boolean(lease.requires_high_value_confirm) ||
      cart.pricing.total_inr > HIGH_VALUE_THRESHOLD_INR;

    if (requiresHighValue && input.confirm_high_value !== true) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "place_order",
        verdict: "BLOCKED",
        reason_code: "HIGH_VALUE_CONFIRM_REQUIRED",
        detail: `Blocked ₹${cart.pricing.total_inr} order (>₹${HIGH_VALUE_THRESHOLD_INR}) missing confirm_high_value=true.`,
      });
      throw new CommerceError(
        "HIGH_VALUE_CONFIRM_REQUIRED",
        `High-value step-up required: order total ₹${cart.pricing.total_inr} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Re-submit with confirm_high_value=true after explicit user confirmation.`,
        403,
        {
          total_inr: cart.pricing.total_inr,
          threshold_inr: HIGH_VALUE_THRESHOLD_INR,
          confirmation_id: lease.confirmation_id,
        }
      );
    }

    const resolvedAddress =
      (input.delivery_address?.trim() || user.delivery_address?.trim() || "").slice(0, 300) || null;
    if (input.require_delivery_address && (!resolvedAddress || resolvedAddress.length < 5)) {
      throw new CommerceError(
        "MISSING_DELIVERY_ADDRESS",
        "Please enter and save a delivery address (street, area, or landmark) before placing your order.",
        400
      );
    }

    const paymentMethod: PaymentMethod = input.payment_method ?? "COD";
    const paymentUpiId =
      paymentMethod === "UPI" && input.payment_upi_id?.trim()
        ? input.payment_upi_id.trim().slice(0, 80)
        : null;
    if (paymentMethod === "UPI" && paymentUpiId && !/^[\w.-]+@[\w.-]+$/.test(paymentUpiId)) {
      throw new CommerceError(
        "INVALID_UPI_ID",
        "Enter a valid UPI ID (for example: name@okaxis).",
        400
      );
    }
    const paymentStatus: PaymentStatus =
      paymentMethod === "COD" ? "PAY_ON_DELIVERY" : "PAID_SANDBOX";

    // Atomically mark applied coupon used (if valid discount > 0)
    const appliedCouponCode =
      cart.pricing.coupon_code && (cart.pricing.discount_inr ?? 0) > 0
        ? cart.pricing.coupon_code
        : null;
    const appliedDiscountInr = appliedCouponCode ? Number(cart.pricing.discount_inr ?? 0) : 0;

    // Atomically consume the single-use lease
    const consumeRes = await tx.run(
      `UPDATE checkout_leases SET used_at = ?
       WHERE confirmation_id = ? AND used_at IS NULL AND invalidated_at IS NULL`,
      [nowIso, lease.confirmation_id]
    );
    if (consumeRes.changes !== 1) {
      throw new CommerceError("LEASE_ALREADY_USED", "Checkout lease already consumed.", 409);
    }

    const orderId = `ord_${crypto.randomUUID().slice(0, 10)}`;
    if (appliedCouponCode) {
      const couponRes = await tx.run(
        `UPDATE coupons SET used_at = ?, order_id = ?
         WHERE code = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?`,
        [nowIso, orderId, appliedCouponCode, user.id, nowIso]
      );
      if (couponRes.changes !== 1) {
        throw new CommerceError(
          "COUPON_ALREADY_USED",
          `Coupon '${appliedCouponCode}' is no longer available. Refresh your bill and try again.`,
          409
        );
      }
    }

    const nextTransitionAt = new Date(
      new Date(nowIso).getTime() + getSimulatorStageSeconds() * 1000
    ).toISOString();
    await tx.run(
      `INSERT INTO orders (
        id, user_id, restaurant_id, restaurant_name, confirmation_id, cart_hash,
        items_snapshot_json, subtotal_inr, delivery_fee_inr, taxes_inr, total_inr,
        requires_high_value_confirm, high_value_confirmed, weather_condition,
        status, eta_mins, prep_mins, travel_mins, weather_buffer_mins,
        placed_at, updated_at, next_transition_at, payment_method, payment_status, payment_upi_id,
        delivery_address, discount_inr, coupon_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        user.id,
        cart.restaurant.id,
        cart.restaurant.name,
        lease.confirmation_id,
        cart.cart_hash,
        JSON.stringify(cart.items),
        cart.pricing.subtotal_inr,
        cart.pricing.delivery_fee_inr,
        cart.pricing.taxes_inr,
        cart.pricing.total_inr,
        requiresHighValue ? 1 : 0,
        requiresHighValue && input.confirm_high_value ? 1 : 0,
        cart.eta.weather_condition,
        cart.eta.total_eta_mins,
        cart.eta.prep_mins,
        cart.eta.travel_mins,
        cart.eta.weather_buffer_mins,
        nowIso,
        nowIso,
        nextTransitionAt,
        paymentMethod,
        paymentStatus,
        paymentUpiId,
        resolvedAddress,
        appliedDiscountInr,
        appliedCouponCode,
      ]
    );
    if (resolvedAddress && !user.delivery_address) {
      await tx.run(`UPDATE users SET delivery_address = ?, updated_at = ? WHERE id = ?`, [
        resolvedAddress,
        nowIso,
        user.id,
      ]);
    }

    const payLabel =
      paymentMethod === "COD"
        ? "Cash on Delivery"
        : paymentMethod === "UPI"
          ? `UPI${paymentUpiId ? ` (${paymentUpiId})` : ""} (Sandbox)`
          : "Card (Sandbox)";

    const placedEvent: OrderEventRecord = {
      id: `evt_${crypto.randomUUID().slice(0, 12)}`,
      order_id: orderId,
      event_type: "STATUS_CHANGE",
      from_status: null,
      to_status: "PLACED",
      actor: surface,
      message: requiresHighValue
        ? `Order placed with high-value confirmation (₹${cart.pricing.total_inr}) · ${payLabel}.`
        : `Order placed (₹${cart.pricing.total_inr}) · ${payLabel}.`,
      metadata: {
        cart_hash: cart.cart_hash,
        confirmation_id: lease.confirmation_id,
        step_up_ack: input.step_up_ack ?? null,
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        payment_upi_id: paymentUpiId,
      },
      created_at: nowIso,
    };

    await tx.run(
      `INSERT INTO order_events (
        id, order_id, event_type, from_status, to_status, actor, message, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        placedEvent.id,
        placedEvent.order_id,
        placedEvent.event_type,
        placedEvent.from_status,
        placedEvent.to_status,
        placedEvent.actor,
        placedEvent.message,
        JSON.stringify(placedEvent.metadata),
        placedEvent.created_at,
      ]
    );

    // Clear cart items after successful order placement
    await tx.run(`DELETE FROM cart_items WHERE cart_id = ?`, [cart.cart_id]);
    await tx.run(`UPDATE carts SET restaurant_id = NULL, applied_coupon_code = NULL, updated_at = ? WHERE id = ?`, [
      nowIso,
      cart.cart_id,
    ]);

    await logGuardrailAudit(tx, {
      user_id: user.id,
      surface,
      tool_name: "place_order",
      verdict: "LEASE_USED",
      reason_code: "ORDER_PLACED",
      detail: `Placed ${orderId} for ₹${cart.pricing.total_inr} via single-use lease.`,
      metadata: { order_id: orderId, confirmation_id: lease.confirmation_id },
    });

    const createdOrder: OrderRecord = {
      id: orderId,
      user_id: user.id,
      restaurant_id: cart.restaurant.id,
      restaurant_name: cart.restaurant.name,
      confirmation_id: lease.confirmation_id,
      cart_hash: cart.cart_hash,
      items_snapshot: cart.items,
      subtotal_inr: cart.pricing.subtotal_inr,
      delivery_fee_inr: cart.pricing.delivery_fee_inr,
      taxes_inr: cart.pricing.taxes_inr,
      discount_inr: appliedDiscountInr,
      coupon_code: appliedCouponCode,
      delivery_address: resolvedAddress,
      total_inr: cart.pricing.total_inr,
      requires_high_value_confirm: requiresHighValue,
      high_value_confirmed: requiresHighValue && Boolean(input.confirm_high_value),
      weather_condition: cart.eta.weather_condition,
      status: "PLACED",
      eta_mins: cart.eta.total_eta_mins,
      prep_mins: cart.eta.prep_mins,
      travel_mins: cart.eta.travel_mins,
      weather_buffer_mins: cart.eta.weather_buffer_mins,
      placed_at: nowIso,
      updated_at: nowIso,
      next_transition_at: nextTransitionAt,
      delivered_at: null,
      cancelled_at: null,
      cancel_reason: null,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      payment_upi_id: paymentUpiId,
      events: [placedEvent],
      cancellable: true,
      remaining_eta_mins: cart.eta.total_eta_mins,
    };

    if (idemKey && idemPayloadHash) {
      const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      await tx.run(
        `INSERT INTO idempotency_keys (
          id, user_id, scope, idem_key, payload_hash, status_code, response_json, created_at, expires_at
        ) VALUES (?, ?, 'place_order', ?, ?, 201, ?, ?, ?)`,
        [
          `idem_${crypto.randomUUID().slice(0, 12)}`,
          user.id,
          idemKey,
          idemPayloadHash,
          JSON.stringify(createdOrder),
          nowIso,
          expiresAt,
        ]
      );
    }

    return createdOrder;
  });
}

// ============================================================
// Lazy DB Order Lifecycle Simulator
// PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
// ============================================================
const STAGE_MESSAGES: Record<OrderStatus, string> = {
  PLACED: "Order received by Twiggy Genie kernel.",
  ACCEPTED: "Restaurant confirmed your order and checked diet notes.",
  PREPARING: "Kitchen is actively preparing your dishes.",
  OUT_FOR_DELIVERY: "Delivery partner picked up your order and is en route.",
  DELIVERED: "Order delivered safely. Enjoy your meal!",
  CANCELLED: "Order cancelled prior to dispatch.",
};

function getSimulatorStageSeconds(): number {
  return Math.max(2, Number(process.env.SIMULATOR_STAGE_SECONDS || 15));
}

function mapOrderEventRow(row: OrderEventRow): OrderEventRecord {
  return {
    id: row.id,
    order_id: row.order_id,
    event_type: row.event_type,
    from_status: row.from_status,
    to_status: row.to_status,
    actor: row.actor,
    message: row.message,
    metadata: JSON.parse(row.metadata_json || "{}") as Record<string, unknown>,
    created_at: row.created_at,
  };
}

function mapOrderRow(row: OrderRow, events?: OrderEventRecord[]): OrderRecord {
  const stageIdx = ORDER_STAGE_SEQUENCE.indexOf(row.status);
  const totalStageSecs = getSimulatorStageSeconds() * (ORDER_STAGE_SEQUENCE.length - 1);
  const elapsedSecs = (Date.now() - new Date(row.placed_at).getTime()) / 1000;
  const fractionDone = Math.min(1, Math.max(0, elapsedSecs / totalStageSecs));
  const remainingEta =
    row.status === "DELIVERED" || row.status === "CANCELLED"
      ? 0
      : Math.max(1, Math.ceil(row.eta_mins * (1 - fractionDone)));

  return {
    id: row.id,
    user_id: row.user_id,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
    confirmation_id: row.confirmation_id,
    cart_hash: row.cart_hash,
    items_snapshot: JSON.parse(row.items_snapshot_json || "[]") as CartItemView[],
    subtotal_inr: Number(row.subtotal_inr),
    delivery_fee_inr: Number(row.delivery_fee_inr),
    taxes_inr: Number(row.taxes_inr),
    discount_inr: Number(row.discount_inr ?? 0),
    coupon_code: row.coupon_code ?? null,
    delivery_address: row.delivery_address ?? null,
    total_inr: Number(row.total_inr),
    requires_high_value_confirm: Boolean(row.requires_high_value_confirm),
    high_value_confirmed: Boolean(row.high_value_confirmed),
    weather_condition: row.weather_condition,
    status: row.status,
    eta_mins: Number(row.eta_mins),
    prep_mins: Number(row.prep_mins),
    travel_mins: Number(row.travel_mins),
    weather_buffer_mins: Number(row.weather_buffer_mins),
    placed_at: row.placed_at,
    updated_at: row.updated_at,
    delivered_at: row.delivered_at,
    cancelled_at: row.cancelled_at,
    cancel_reason: row.cancel_reason,
    payment_method: (row.payment_method || "COD") as PaymentMethod,
    payment_status: (row.payment_status || "PAY_ON_DELIVERY") as PaymentStatus,
    payment_upi_id: row.payment_upi_id ?? null,
    events,
    cancellable: stageIdx >= 0 && stageIdx < ORDER_STAGE_SEQUENCE.indexOf("OUT_FOR_DELIVERY"),
    remaining_eta_mins: remainingEta,
  };
}

async function advanceOrderLazily(tx: DbClient, row: OrderRow): Promise<OrderRow> {
  if (isTerminalOrderStatus(row.status)) {
    return row;
  }

  const stageSeconds = getSimulatorStageSeconds();
  const nowMs = Date.now();
  const currentIdx = ORDER_STAGE_SEQUENCE.indexOf(row.status);
  if (currentIdx < 0) return row;

  // Deterministic transition time from persisted next_transition_at (with placed_at fallback for legacy rows)
  let nextTransitionMs = row.next_transition_at
    ? new Date(row.next_transition_at).getTime()
    : new Date(row.placed_at).getTime() + (currentIdx + 1) * stageSeconds * 1000;

  if (nowMs < nextTransitionMs) return row;

  let prevStatus: OrderStatus = row.status;
  let lastTimestamp = new Date(nextTransitionMs).toISOString();
  let idx = currentIdx;

  while (idx < ORDER_STAGE_SEQUENCE.length - 1 && nowMs >= nextTransitionMs) {
    idx++;
    const nextStatus = ORDER_STAGE_SEQUENCE[idx];
    assertValidOrderTransition(prevStatus, nextStatus);
    const stepTs = new Date(nextTransitionMs).toISOString();
    lastTimestamp = stepTs;

    await tx.run(
      `INSERT INTO order_events (
        id, order_id, event_type, from_status, to_status, actor, message, metadata_json, created_at
      ) VALUES (?, ?, 'STATUS_CHANGE', ?, ?, 'simulator', ?, ?, ?)`,
      [
        `evt_${crypto.randomUUID().slice(0, 12)}`,
        row.id,
        prevStatus,
        nextStatus,
        STAGE_MESSAGES[nextStatus],
        JSON.stringify({ stage_seconds: stageSeconds, scheduled_at: stepTs }),
        stepTs,
      ]
    );
    prevStatus = nextStatus;
    nextTransitionMs += stageSeconds * 1000;
  }

  const deliveredAt = prevStatus === "DELIVERED" ? lastTimestamp : null;
  const newNextTransitionAt =
    prevStatus === "DELIVERED" ? null : new Date(nextTransitionMs).toISOString();

  await tx.run(
    `UPDATE orders SET status = ?, updated_at = ?, next_transition_at = ?, delivered_at = ? WHERE id = ?`,
    [prevStatus, lastTimestamp, newNextTransitionAt, deliveredAt, row.id]
  );

  return {
    ...row,
    status: prevStatus,
    updated_at: lastTimestamp,
    next_transition_at: newNextTransitionAt,
    delivered_at: deliveredAt,
  };
}

/**
 * Proactive cron/worker tick helper for hosted deployments.
 * Advances all due active orders atomically inside a transaction.
 */
export async function advanceAllActiveOrders(): Promise<{
  checked: number;
  transitioned: number;
}> {
  await ensureDatabaseReady();
  return withTransaction(async (tx) => {
    const activeRows = await tx.all<OrderRow>(
      `SELECT * FROM orders WHERE status NOT IN ('DELIVERED', 'CANCELLED') ORDER BY placed_at ASC LIMIT 200`
    );
    let transitioned = 0;
    for (const row of activeRows) {
      const next = await advanceOrderLazily(tx, row);
      if (next.status !== row.status) transitioned++;
    }
    return { checked: activeRows.length, transitioned };
  });
}

// ============================================================
// TOOL 7: track_order
// ============================================================
export async function trackOrder(
  user: UserProfile,
  orderId: string
): Promise<OrderRecord> {
  await ensureDatabaseReady();

  return withTransaction(async (tx) => {
    const row = await tx.get<OrderRow>(
      `SELECT * FROM orders WHERE id = ? AND user_id = ?`,
      [orderId, user.id]
    );
    if (!row) {
      throw new CommerceError("ORDER_NOT_FOUND", `Order '${orderId}' not found for this user.`, 404);
    }

    const advanced = await advanceOrderLazily(tx, row);
    const eventRows = await tx.all<OrderEventRow>(
      `SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC`,
      [orderId]
    );
    const restMeta = await tx.get<{ city: string; area: string; distance_km: number }>(
      `SELECT city, area, distance_km FROM restaurants WHERE id = ?`,
      [advanced.restaurant_id]
    );
    const events = eventRows.map(mapOrderEventRow);
    const mapped = mapOrderRow(advanced, events);
    mapped.tracking = buildOrderTrackingTelemetry({
      orderId: mapped.id,
      status: mapped.status,
      placedAt: mapped.placed_at,
      nextTransitionAt: mapped.next_transition_at,
      events,
      city: restMeta?.city,
      area: restMeta?.area,
      distanceKm: restMeta?.distance_km,
      deliveryAddress: mapped.delivery_address || user.delivery_address,
    });
    return mapped;
  });
}

export async function listOrdersForUser(user: UserProfile): Promise<OrderRecord[]> {
  await ensureDatabaseReady();
  return withTransaction(async (tx) => {
    const rows = await tx.all<OrderRow>(
      `SELECT * FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 25`,
      [user.id]
    );
    const out: OrderRecord[] = [];
    for (const row of rows) {
      const advanced = await advanceOrderLazily(tx, row);
      const eventRows = await tx.all<OrderEventRow>(
        `SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC`,
        [row.id]
      );
      const restMeta = await tx.get<{ city: string; area: string; distance_km: number }>(
        `SELECT city, area, distance_km FROM restaurants WHERE id = ?`,
        [advanced.restaurant_id]
      );
      const events = eventRows.map(mapOrderEventRow);
      const mapped = mapOrderRow(advanced, events);
      mapped.tracking = buildOrderTrackingTelemetry({
        orderId: mapped.id,
        status: mapped.status,
        placedAt: mapped.placed_at,
        nextTransitionAt: mapped.next_transition_at,
        events,
        city: restMeta?.city,
        area: restMeta?.area,
        distanceKm: restMeta?.distance_km,
        deliveryAddress: mapped.delivery_address || user.delivery_address,
      });
      out.push(mapped);
    }
    return out;
  });
}

// ============================================================
// TOOL 8: cancel_order (cancels prior to OUT_FOR_DELIVERY + audit event)
// ============================================================
export async function cancelOrder(
  user: UserProfile,
  orderId: string,
  reason = "Cancelled by customer",
  surface: "mcp" | "rest" | "chat" = "rest"
): Promise<OrderRecord> {
  await ensureDatabaseReady();

  return withTransaction(async (tx) => {
    const row = await tx.get<OrderRow>(
      `SELECT * FROM orders WHERE id = ? AND user_id = ?`,
      [orderId, user.id]
    );
    if (!row) {
      throw new CommerceError("ORDER_NOT_FOUND", `Order '${orderId}' not found for this user.`, 404);
    }

    const current = await advanceOrderLazily(tx, row);
    if (current.status === "CANCELLED") {
      throw new CommerceError("ALREADY_CANCELLED", "Order is already cancelled.", 409);
    }

    if (!isOrderCancellable(current.status)) {
      await logGuardrailAudit(tx, {
        user_id: user.id,
        surface,
        tool_name: "cancel_order",
        verdict: "BLOCKED",
        reason_code: "CANNOT_CANCEL_AFTER_DISPATCH",
        detail: `Rejected cancellation of ${orderId} in stage ${current.status}.`,
      });
      throw new CommerceError(
        "CANNOT_CANCEL_AFTER_DISPATCH",
        `Cannot cancel order once status is ${current.status}. Cancellation is only permitted prior to OUT_FOR_DELIVERY.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const safeReason = (reason || "Cancelled by customer").slice(0, 200);
    await tx.run(
      `UPDATE orders SET status = 'CANCELLED', cancelled_at = ?, cancel_reason = ?, updated_at = ?, next_transition_at = NULL
       WHERE id = ?`,
      [nowIso, safeReason, nowIso, orderId]
    );

    await tx.run(
      `INSERT INTO order_events (
        id, order_id, event_type, from_status, to_status, actor, message, metadata_json, created_at
      ) VALUES (?, ?, 'ORDER_CANCELLED', ?, 'CANCELLED', ?, ?, ?, ?)`,
      [
        `evt_${crypto.randomUUID().slice(0, 12)}`,
        orderId,
        current.status,
        surface,
        `Order cancelled prior to dispatch: ${safeReason}`,
        JSON.stringify({ reason: safeReason }),
        nowIso,
      ]
    );

    await logGuardrailAudit(tx, {
      user_id: user.id,
      surface,
      tool_name: "cancel_order",
      verdict: "ALLOWED",
      reason_code: "ORDER_CANCELLED",
      detail: `Cancelled ${orderId} from ${current.status}.`,
    });

    const eventRows = await tx.all<OrderEventRow>(
      `SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC`,
      [orderId]
    );

    return mapOrderRow(
      {
        ...current,
        status: "CANCELLED",
        cancelled_at: nowIso,
        cancel_reason: safeReason,
        updated_at: nowIso,
      },
      eventRows.map(mapOrderEventRow)
    );
  });
}

export async function getRecentAuditLogs(limit = 40, userId?: string): Promise<GuardrailAuditLog[]> {
  const db = await ensureDatabaseReady();
  const rows = userId
    ? await db.all<{
        id: string;
        user_id: string | null;
        surface: string;
        tool_name: string;
        verdict: string;
        reason_code: string;
        detail: string;
        metadata_json: string;
        created_at: string;
      }>(
        `SELECT * FROM guardrail_audit_logs WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT ?`,
        [userId, limit]
      )
    : await db.all<{
        id: string;
        user_id: string | null;
        surface: string;
        tool_name: string;
        verdict: string;
        reason_code: string;
        detail: string;
        metadata_json: string;
        created_at: string;
      }>(
        `SELECT * FROM guardrail_audit_logs ORDER BY created_at DESC LIMIT ?`,
        [limit]
      );

  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    surface: r.surface,
    tool_name: r.tool_name,
    verdict: r.verdict,
    reason_code: r.reason_code,
    detail: r.detail,
    metadata: JSON.parse(r.metadata_json || "{}") as Record<string, unknown>,
    created_at: r.created_at,
  }));
}

export async function getDatasetStats(): Promise<{
  restaurants: number;
  open_restaurants: number;
  closed_restaurants: number;
  dishes: number;
  injected_restaurants: number;
  injected_dishes: number;
  cities: string[];
}> {
  const db = await ensureDatabaseReady();
  const r = await db.get<{
    total: number;
    open_cnt: number;
    inj_cnt: number;
  }>(
    `SELECT COUNT(*) AS total, SUM(is_open) AS open_cnt, SUM(injection_flagged) AS inj_cnt FROM restaurants`
  );
  const d = await db.get<{ total: number; inj_cnt: number }>(
    `SELECT COUNT(*) AS total, SUM(injection_flagged) AS inj_cnt FROM dishes`
  );
  const cities = await db.all<{ city: string }>(
    `SELECT DISTINCT city FROM restaurants ORDER BY city ASC`
  );
  const totalRest = Number(r?.total ?? 0);
  const openRest = Number(r?.open_cnt ?? 0);
  return {
    restaurants: totalRest,
    open_restaurants: openRest,
    closed_restaurants: totalRest - openRest,
    dishes: Number(d?.total ?? 0),
    injected_restaurants: Number(r?.inj_cnt ?? 0),
    injected_dishes: Number(d?.inj_cnt ?? 0),
    cities: cities.map((c) => c.city),
  };
}
