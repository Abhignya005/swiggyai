import crypto from "node:crypto";
import { canManageRestaurant } from "../../auth/rbac";
import { ensureDatabaseReady, withTransaction } from "../../db";
import type { UserProfile } from "../../types";

/**
 * GenieFoodShare: Pilot surplus food redistribution connecting participating
 * restaurants and verified redistribution organizations.
 * Food-safety & legal compliance must be verified before real-world pilots.
 */
export async function listSurplusFoodListings(status = "AVAILABLE") {
  const db = await ensureDatabaseReady();
  return db.all(
    `SELECT s.*, r.name AS restaurant_name, r.city
     FROM surplus_food_listings s
     JOIN restaurants r ON r.id = s.restaurant_id
     WHERE s.status = ? ORDER BY s.collect_before ASC LIMIT 30`,
    [status]
  );
}

export async function createSurplusListing(
  user: UserProfile,
  input: {
    restaurant_id: string;
    title: string;
    quantity_meals: number;
    collect_before: string;
    storage_note?: string;
  }
) {
  if (!canManageRestaurant(user, input.restaurant_id)) {
    return { ok: false, error: "FORBIDDEN_MERCHANT_ONLY" };
  }
  const db = await ensureDatabaseReady();
  const id = `sur_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO surplus_food_listings (
      id, restaurant_id, title, quantity_meals, reserved_meals,
      prepared_at, collect_before, storage_note, status, created_at
    ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, 'AVAILABLE', ?)`,
    [
      id,
      input.restaurant_id,
      input.title.slice(0, 120),
      Math.max(1, Math.round(input.quantity_meals)),
      now,
      input.collect_before,
      input.storage_note || "Keep refrigerated until pickup",
      now,
    ]
  );
  return { ok: true, id };
}

export async function reserveSurplusMeals(
  user: UserProfile,
  input: { listing_id: string; organization_id: string; quantity_meals: number }
) {
  if (user.role !== "ADMIN" && user.role !== "MERCHANT") {
    return { ok: false, error: "FORBIDDEN_AUTHORIZED_PARTNER_REQUIRED" };
  }

  return withTransaction(async (tx) => {
    const listing = await tx.get<{
      id: string; quantity_meals: number; reserved_meals: number; collect_before: string; status: string;
    }>("SELECT * FROM surplus_food_listings WHERE id = ?", [input.listing_id]);

    if (!listing) return { ok: false, error: "LISTING_NOT_FOUND" };
    if (listing.status !== "AVAILABLE") return { ok: false, error: "LISTING_UNAVAILABLE" };
    if (new Date(listing.collect_before).getTime() < Date.now()) {
      return { ok: false, error: "LISTING_EXPIRED" };
    }
    const avail = listing.quantity_meals - listing.reserved_meals;
    if (input.quantity_meals <= 0 || input.quantity_meals > avail) {
      return { ok: false, error: "INSUFFICIENT_QUANTITY" };
    }

    const nextReserved = listing.reserved_meals + input.quantity_meals;
    const nextStatus = nextReserved >= listing.quantity_meals ? "RESERVED" : "AVAILABLE";
    await tx.run(
      "UPDATE surplus_food_listings SET reserved_meals = ?, status = ? WHERE id = ?",
      [nextReserved, nextStatus, listing.id]
    );

    const resId = `sres_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    await tx.run(
      `INSERT INTO surplus_reservations (
        id, listing_id, organization_id, reserved_by_user_id, quantity_meals, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'RESERVED', ?, ?)`,
      [resId, listing.id, input.organization_id, user.id, input.quantity_meals, now, now]
    );
    return { ok: true, reservation_id: resId, remaining_meals: listing.quantity_meals - nextReserved };
  });
}
