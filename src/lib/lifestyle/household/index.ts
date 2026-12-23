import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export async function createHousehold(
  ownerUserId: string,
  ownerName: string,
  name: string,
  monthlyBudgetInr = 8000
) {
  const db = await ensureDatabaseReady();
  const id = `hh_${crypto.randomUUID().slice(0, 10)}`;
  const inviteCode = `HH-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO households (id, owner_user_id, name, invite_code, monthly_budget_inr, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, ownerUserId, name.trim().slice(0, 80), inviteCode, monthlyBudgetInr, now]
  );
  await db.run(
    `INSERT INTO household_members (id, household_id, user_id, role, display_name, joined_at)
     VALUES (?, ?, ?, 'OWNER', ?, ?)`,
    [`hhm_${crypto.randomUUID().slice(0, 10)}`, id, ownerUserId, ownerName, now]
  );
  return { id, name, invite_code: inviteCode, monthly_budget_inr: monthlyBudgetInr, created_at: now };
}

export async function joinHousehold(userId: string, displayName: string, inviteCode: string) {
  const db = await ensureDatabaseReady();
  const hh = await db.get<{ id: string; name: string }>(
    "SELECT id, name FROM households WHERE invite_code = ?",
    [inviteCode.trim().toUpperCase()]
  );
  if (!hh) return { joined: false, error: "HOUSEHOLD_NOT_FOUND" };

  await db.run(
    `INSERT INTO household_members (id, household_id, user_id, role, display_name, joined_at)
     VALUES (?, ?, ?, 'ADULT', ?, ?) ON CONFLICT (household_id, user_id) DO NOTHING`,
    [`hhm_${crypto.randomUUID().slice(0, 10)}`, hh.id, userId, displayName, new Date().toISOString()]
  );
  return { joined: true, household_id: hh.id, name: hh.name };
}

export async function listUserHouseholds(userId: string) {
  const db = await ensureDatabaseReady();
  return db.all<{ id: string; name: string; invite_code: string; monthly_budget_inr: number; role: string }>(
    `SELECT h.id, h.name, h.invite_code, h.monthly_budget_inr, m.role
     FROM households h
     JOIN household_members m ON m.household_id = h.id
     WHERE m.user_id = ? ORDER BY h.created_at DESC`,
    [userId]
  );
}

export async function addHouseholdPantryItem(
  userId: string,
  householdId: string,
  item: { name: string; quantity?: number; unit?: string }
) {
  const db = await ensureDatabaseReady();
  const member = await db.get<{ id: string }>(
    "SELECT id FROM household_members WHERE household_id = ? AND user_id = ?",
    [householdId, userId]
  );
  if (!member) return { ok: false, error: "FORBIDDEN_NOT_HOUSEHOLD_MEMBER" };

  const id = `hhp_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO household_pantry_items (id, household_id, name, quantity, unit, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, householdId, item.name.trim(), item.quantity ?? 1, item.unit || "unit", userId, new Date().toISOString()]
  );
  return { ok: true, id };
}
