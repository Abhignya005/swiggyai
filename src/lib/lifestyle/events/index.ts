import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { hybridSearchDishes } from "../../rag/hybrid";
import type { UserProfile } from "../../types";

/**
 * GenieHost: Intelligent Event Food Management (parties, hackathons, family gatherings).
 * Keeps guest dietary & allergen details private inside optimization.
 */
export async function createFoodEvent(
  organizer: UserProfile,
  input: {
    name: string;
    event_type?: string;
    event_date: string;
    guest_count: number;
    total_budget_inr: number;
  }
) {
  const db = await ensureDatabaseReady();
  const guests = Math.max(2, Math.min(200, Math.round(input.guest_count)));
  const budget = Math.max(300, Math.round(input.total_budget_inr));
  const perGuestBudget = Math.floor(budget / guests);

  const rag = await hybridSearchDishes(organizer, {
    query: "platter biryani paneer dosa feast",
    city: organizer.default_city,
    max_price_inr: Math.max(150, perGuestBudget * 2),
    open_only: true,
    limit: 6,
  });

  const proposals = rag.results.slice(0, 3).map((r) => ({
    restaurant_name: r.restaurant_name,
    dish_name: r.name,
    per_guest_est_inr: r.price_inr,
    total_est_inr: Math.min(budget, Math.round(r.price_inr * Math.ceil(guests / 2))),
    capacity_note: "Estimated menu option; confirm bulk preparation directly with restaurant.",
  }));

  const id = `evt_${crypto.randomUUID().slice(0, 10)}`;
  const inviteCode = `EV-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO food_events (
      id, organizer_user_id, name, event_type, event_date, guest_count,
      total_budget_inr, invite_code, menu_proposals_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLANNING', ?)`,
    [
      id,
      organizer.id,
      input.name.trim().slice(0, 100),
      input.event_type || "CELEBRATION",
      input.event_date,
      guests,
      budget,
      inviteCode,
      JSON.stringify(proposals),
      now,
    ]
  );

  return {
    id,
    name: input.name,
    event_type: input.event_type || "CELEBRATION",
    event_date: input.event_date,
    guest_count: guests,
    total_budget_inr: budget,
    per_guest_budget_inr: perGuestBudget,
    invite_code: inviteCode,
    menu_proposals: proposals,
    privacy_note: "Individual guest dietary restrictions remain private during planning.",
    status: "PLANNING",
  };
}

export async function addEventGuestPreference(
  eventId: string,
  guest: { user_id?: string; display_name: string; diet_preference?: string; allergens?: string[]; rsvp?: string }
) {
  const db = await ensureDatabaseReady();
  const evt = await db.get<{ id: string }>("SELECT id FROM food_events WHERE id = ?", [eventId]);
  if (!evt) return { ok: false, error: "EVENT_NOT_FOUND" };

  const id = `eg_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO event_guests (id, event_id, user_id, display_name, rsvp, diet_preference, allergens_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      eventId,
      guest.user_id ?? null,
      guest.display_name.slice(0, 80),
      guest.rsvp || "YES",
      guest.diet_preference || "ANY",
      JSON.stringify(guest.allergens || []),
      new Date().toISOString(),
    ]
  );
  return { ok: true, id };
}

export async function listUserEvents(userId: string) {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string; name: string; event_type: string; event_date: string;
    guest_count: number; total_budget_inr: number; invite_code: string;
    menu_proposals_json: string; status: string;
  }>("SELECT * FROM food_events WHERE organizer_user_id = ? ORDER BY created_at DESC LIMIT 15", [userId]);

  return rows.map((r) => ({
    ...r,
    menu_proposals: JSON.parse(r.menu_proposals_json || "[]"),
  }));
}
