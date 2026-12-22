import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import { evaluateDishGuardrails } from "../policy/engine";
import { calculateBillPaise } from "./budget-optimizer";
import type { AllergenTag, DietPreference, DishDietTag, SpiceLevel, UserProfile, WeatherCondition } from "../types";

export interface GroupSummary {
  id: string;
  invite_code: string;
  organizer_user_id: string;
  name: string;
  city: string;
  total_budget_paise: number;
  selected_restaurant_id: string | null;
  status: string;
  member_count: number;
  approved_count: number;
  created_at: string;
  updated_at: string;
}

export interface GroupOptimizationResult {
  feasible: boolean;
  reason?: string;
  restaurant_id?: string;
  restaurant_name?: string;
  total_paise?: number;
  delivery_fee_paise?: number;
  taxes_paise?: number;
  remaining_budget_paise?: number;
  allocations: Array<{
    member_label: string; // Privacy-safe (does NOT leak raw private allergens to peers!)
    diet_matched: boolean;
    dish_id: string;
    dish_name: string;
    item_price_paise: number;
    delivery_share_paise: number;
    tax_share_paise: number;
    total_share_paise: number;
  }>;
}

export async function createOrderGroup(
  organizer: UserProfile,
  input: {
    name: string;
    city?: string;
    total_budget_inr: number;
    display_name?: string;
    individual_budget_inr?: number;
  }
): Promise<GroupSummary> {
  const db = await ensureDatabaseReady();
  const id = `grp_${crypto.randomUUID().slice(0, 10)}`;
  const inviteCode = `TG-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();
  const totalBudgetPaise = Math.max(10000, Math.round(input.total_budget_inr * 100));
  const indivPaise = Math.round((input.individual_budget_inr ?? input.total_budget_inr) * 100);
  const city = (input.city || organizer.default_city || "Bengaluru").trim();

  await withTransaction(async (tx) => {
    await tx.run(
      `INSERT INTO order_groups (
        id, invite_code, organizer_user_id, name, city, total_budget_paise, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
      [id, inviteCode, organizer.id, input.name.trim().slice(0, 80), city, totalBudgetPaise, now, now]
    );
    await tx.run(
      `INSERT INTO group_members (
        id, group_id, user_id, display_name, diet_preference, allergens_json,
        individual_budget_paise, approved, joined_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        `gm_${crypto.randomUUID().slice(0, 10)}`,
        id,
        organizer.id,
        (input.display_name || organizer.name || "Organizer").slice(0, 50),
        organizer.diet_preference,
        JSON.stringify(organizer.allergens),
        indivPaise,
        now,
      ]
    );
  });

  return {
    id,
    invite_code: inviteCode,
    organizer_user_id: organizer.id,
    name: input.name.trim().slice(0, 80),
    city,
    total_budget_paise: totalBudgetPaise,
    selected_restaurant_id: null,
    status: "OPEN",
    member_count: 1,
    approved_count: 0,
    created_at: now,
    updated_at: now,
  };
}

export async function joinOrderGroup(
  user: UserProfile,
  input: {
    invite_code: string;
    display_name?: string;
    diet_preference?: DietPreference;
    allergens?: AllergenTag[];
    individual_budget_inr?: number;
    preferred_cuisine?: string;
  }
): Promise<{ group_id: string; member_id: string; status: string }> {
  const db = await ensureDatabaseReady();
  const group = await db.get<{ id: string; status: string }>(
    `SELECT id, status FROM order_groups WHERE invite_code = ?`,
    [input.invite_code.trim().toUpperCase()]
  );
  if (!group) throw new Error("GROUP_NOT_FOUND");
  if (group.status === "ORDERED" || group.status === "CANCELLED") {
    throw new Error("GROUP_CLOSED");
  }

  const now = new Date().toISOString();
  const memberId = `gm_${crypto.randomUUID().slice(0, 10)}`;
  const diet = input.diet_preference ?? user.diet_preference;
  const allergens = input.allergens ?? user.allergens;
  const indivPaise = Math.round((input.individual_budget_inr ?? 0) * 100);

  await db.run(
    `INSERT INTO group_members (
      id, group_id, user_id, display_name, diet_preference, allergens_json,
      individual_budget_paise, preferred_cuisine, approved, joined_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT (group_id, user_id) DO UPDATE SET
      display_name = excluded.display_name,
      diet_preference = excluded.diet_preference,
      allergens_json = excluded.allergens_json,
      individual_budget_paise = excluded.individual_budget_paise,
      preferred_cuisine = excluded.preferred_cuisine,
      approved = 0`,
    [
      memberId,
      group.id,
      user.id,
      (input.display_name || user.name || "Friend").slice(0, 50),
      diet,
      JSON.stringify(allergens),
      indivPaise,
      input.preferred_cuisine ?? null,
      now,
    ]
  );
  return { group_id: group.id, member_id: memberId, status: "JOINED" };
}

export async function listGroupsForUser(user: UserProfile): Promise<GroupSummary[]> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string;
    invite_code: string;
    organizer_user_id: string;
    name: string;
    city: string;
    total_budget_paise: number;
    selected_restaurant_id: string | null;
    status: string;
    member_count: number;
    approved_count: number;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT g.*,
            (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS member_count,
            (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id AND m.approved = 1) AS approved_count
     FROM order_groups g
     WHERE g.organizer_user_id = ?
        OR EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = ?)
     ORDER BY g.updated_at DESC LIMIT 20`,
    [user.id, user.id]
  );
  return rows.map((r) => ({
    ...r,
    total_budget_paise: Number(r.total_budget_paise),
    member_count: Number(r.member_count),
    approved_count: Number(r.approved_count),
  }));
}

/**
 * Constraint-based Group Ordering Solver.
 * - Finds an open restaurant in the group city where EVERY participant gets a safe dish
 *   satisfying their OWN diet + allergen restrictions (never silently relaxed!)
 * - Allocates delivery fee + GST fairly in integer paise (remainder goes to organizer/first member)
 * - Does NOT expose private allergen lists of participants to other members!
 */
export async function optimizeOrderGroup(
  requester: UserProfile,
  groupId: string,
  weatherCondition: WeatherCondition = "CLEAR"
): Promise<GroupOptimizationResult> {
  const db = await ensureDatabaseReady();
  const group = await db.get<{
    id: string;
    organizer_user_id: string;
    city: string;
    total_budget_paise: number;
  }>(`SELECT id, organizer_user_id, city, total_budget_paise FROM order_groups WHERE id = ?`, [groupId]);
  if (!group) throw new Error("GROUP_NOT_FOUND");

  const members = await db.all<{
    id: string;
    user_id: string;
    display_name: string;
    diet_preference: DietPreference;
    allergens_json: string;
    individual_budget_paise: number;
  }>(`SELECT * FROM group_members WHERE group_id = ? ORDER BY joined_at ASC`, [groupId]);

  const isMember =
    group.organizer_user_id === requester.id ||
    members.some((m) => m.user_id === requester.id);
  if (!isMember) throw new Error("FORBIDDEN");
  if (members.length === 0) {
    return { feasible: false, reason: "Group has no participants yet.", allocations: [] };
  }

  const restaurants = await db.all<{ id: string; name: string; is_open: number }>(
    `SELECT id, name, is_open FROM restaurants WHERE LOWER(city) = LOWER(?) AND is_open = 1 ORDER BY rating DESC LIMIT 30`,
    [group.city]
  );

  for (const rest of restaurants) {
    const dishes = await db.all<{
      id: string;
      name: string;
      price_inr: number;
      diet_tag: DishDietTag;
      is_jain_compatible: number;
      contains_onion_garlic: number;
      contains_root_veg: number;
      allergens_json: string;
      tags_json: string;
      spice_level: SpiceLevel;
      is_available: number;
      sanitized_description: string;
    }>(`SELECT * FROM dishes WHERE restaurant_id = ? AND is_available = 1 ORDER BY price_inr ASC`, [
      rest.id,
    ]);

    const picked: Array<{ member: (typeof members)[number]; dish: (typeof dishes)[number] }> = [];
    let allSatisfied = true;

    for (const member of members) {
      const allergens = JSON.parse(member.allergens_json || "[]") as AllergenTag[];
      const maxIndivPaise =
        member.individual_budget_paise > 0 ? member.individual_budget_paise : group.total_budget_paise;

      const safeDish = dishes.find((d) => {
        if (d.price_inr * 100 > maxIndivPaise) return false;
        const guard = evaluateDishGuardrails(
          { diet_preference: member.diet_preference, allergens },
          {
            name: d.name,
            diet_tag: d.diet_tag,
            is_jain_compatible: Boolean(d.is_jain_compatible),
            contains_onion_garlic: Boolean(d.contains_onion_garlic),
            contains_root_veg: Boolean(d.contains_root_veg),
            allergens: JSON.parse(d.allergens_json || "[]") as AllergenTag[],
            tags: JSON.parse(d.tags_json || "[]") as string[],
            sanitized_description: d.sanitized_description,
            is_available: Boolean(d.is_available),
          }
        );
        return guard.status === "ALLOWED";
      });

      if (!safeDish) {
        allSatisfied = false;
        break;
      }
      picked.push({ member, dish: safeDish });
    }

    if (!allSatisfied) continue;

    const subtotalPaise = picked.reduce((s, p) => s + Math.round(p.dish.price_inr * 100), 0);
    const bill = calculateBillPaise(subtotalPaise, weatherCondition);
    if (bill.total_paise > Number(group.total_budget_paise)) continue;

    const n = picked.length;
    const baseDeliveryShare = Math.floor(bill.delivery_fee_paise / n);
    const delivRemainder = bill.delivery_fee_paise - baseDeliveryShare * n;
    const baseTaxShare = Math.floor(bill.taxes_paise / n);
    const taxRemainder = bill.taxes_paise - baseTaxShare * n;

    const allocations = picked.map((p, idx) => {
      const itemPrice = Math.round(p.dish.price_inr * 100);
      const deliveryShare = baseDeliveryShare + (idx === 0 ? delivRemainder : 0);
      const taxShare = baseTaxShare + (idx === 0 ? taxRemainder : 0);
      return {
        member_label: p.member.display_name,
        diet_matched: true,
        dish_id: p.dish.id,
        dish_name: p.dish.name,
        item_price_paise: itemPrice,
        delivery_share_paise: deliveryShare,
        tax_share_paise: taxShare,
        total_share_paise: itemPrice + deliveryShare + taxShare,
      };
    });

    await withTransaction(async (tx) => {
      const now = new Date().toISOString();
      await tx.run(`DELETE FROM group_items WHERE group_id = ?`, [groupId]);
      for (const p of picked) {
        await tx.run(
          `INSERT INTO group_items (id, group_id, dish_id, assigned_user_id, is_shared, quantity, unit_price_paise, added_at)
           VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
          [
            `gi_${crypto.randomUUID().slice(0, 10)}`,
            groupId,
            p.dish.id,
            p.member.user_id,
            Math.round(p.dish.price_inr * 100),
            now,
          ]
        );
      }
      await tx.run(
        `UPDATE order_groups SET selected_restaurant_id = ?, status = 'OPTIMIZED', updated_at = ? WHERE id = ?`,
        [rest.id, now, groupId]
      );
    });

    return {
      feasible: true,
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      total_paise: bill.total_paise,
      delivery_fee_paise: bill.delivery_fee_paise,
      taxes_paise: bill.taxes_paise,
      remaining_budget_paise: Number(group.total_budget_paise) - bill.total_paise,
      allocations,
    };
  }

  return {
    feasible: false,
    reason: `No single open restaurant in ${group.city} satisfies every participant's hard dietary/allergen constraints within ₹${(Number(group.total_budget_paise) / 100).toFixed(0)}. Hard constraints were NOT relaxed.`,
    allocations: [],
  };
}

export async function approveGroupOrder(user: UserProfile, groupId: string): Promise<{ approved: boolean }> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    `UPDATE group_members SET approved = 1 WHERE group_id = ? AND user_id = ?`,
    [groupId, user.id]
  );
  return { approved: res.changes > 0 };
}

