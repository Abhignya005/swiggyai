import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { canManageRestaurant, isMerchantOrAdmin } from "@/lib/auth/rbac";
import { ensureDatabaseReady } from "@/lib/db";
import { sanitizeUntrustedText } from "@/lib/policy/sanitizer";
import { quarantineMerchantContent } from "@/lib/security/genieguard";
import { bumpPublicCatalogVersion } from "@/lib/infra/cache";
import { linkMerchantDishIngredient } from "@/lib/policy/ingredient-graph";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchDishSchema = z.object({
  dish_id: z.string().min(1),
  price_inr: z.number().int().min(10).max(50000).optional(),
  is_available: z.boolean().optional(),
  raw_description: z.string().max(600).optional(),
  add_ingredient: z.string().max(64).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isMerchantOrAdmin(user)) {
    return NextResponse.json({ error: "FORBIDDEN", message: "MERCHANT or ADMIN role required." }, { status: 403 });
  }

  const sp = new URL(request.url).searchParams;
  const restId = sp.get("restaurant_id") || user.merchant_restaurant_id || "rest_001";
  if (!canManageRestaurant(user, restId)) {
    return NextResponse.json({ error: "FORBIDDEN_RESTAURANT" }, { status: 403 });
  }

  const db = await ensureDatabaseReady();
  const [restaurant, dishes, orders] = await Promise.all([
    db.get<Record<string, unknown>>(
      `SELECT id, name, city, area, is_open, rating, sanitized_description, injection_flagged FROM restaurants WHERE id = ?`,
      [restId]
    ),
    db.all<Record<string, unknown>>(
      `SELECT id, name, category, price_inr, diet_tag, is_available, sanitized_description, injection_flagged FROM dishes WHERE restaurant_id = ? ORDER BY name ASC`,
      [restId]
    ),
    db.all<Record<string, unknown>>(
      `SELECT id, status, total_inr, placed_at FROM orders WHERE restaurant_id = ? ORDER BY placed_at DESC LIMIT 20`,
      [restId]
    ),
  ]);

  return NextResponse.json({ restaurant, dishes, orders });
}

export async function PATCH(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isMerchantOrAdmin(user)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const parsed = patchDishSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await ensureDatabaseReady();
  const dish = await db.get<{ id: string; restaurant_id: string }>(
    `SELECT id, restaurant_id FROM dishes WHERE id = ?`,
    [parsed.data.dish_id]
  );
  if (!dish) return NextResponse.json({ error: "DISH_NOT_FOUND" }, { status: 404 });
  if (!canManageRestaurant(user, dish.restaurant_id)) {
    return NextResponse.json({ error: "FORBIDDEN_RESTAURANT" }, { status: 403 });
  }

  let quarantineResult: { quarantined: boolean; risk_score: number; patterns: string[] } | null = null;

  if (parsed.data.price_inr !== undefined) {
    await db.run(`UPDATE dishes SET price_inr = ? WHERE id = ?`, [parsed.data.price_inr, dish.id]);
  }
  if (parsed.data.is_available !== undefined) {
    await db.run(`UPDATE dishes SET is_available = ? WHERE id = ?`, [parsed.data.is_available ? 1 : 0, dish.id]);
  }
  if (parsed.data.raw_description !== undefined) {
    const san = sanitizeUntrustedText(parsed.data.raw_description);
    await db.run(
      `UPDATE dishes SET raw_description = ?, sanitized_description = ?, injection_flagged = ?, injection_patterns_json = ? WHERE id = ?`,
      [parsed.data.raw_description, san.sanitized, san.injectionFlagged ? 1 : 0, JSON.stringify(san.patterns), dish.id]
    );
    quarantineResult = await quarantineMerchantContent({
      entity_type: "dish",
      entity_id: dish.id,
      raw_text: parsed.data.raw_description,
    });
  }
  if (parsed.data.add_ingredient) {
    await linkMerchantDishIngredient({
      dish_id: dish.id,
      ingredient_name: parsed.data.add_ingredient,
    });
  }

  await bumpPublicCatalogVersion();
  return NextResponse.json({ ok: true, dish_id: dish.id, quarantine: quarantineResult });
}

