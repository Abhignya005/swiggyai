import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { findSafeSubstitutes } from "../../commerce/substitutes";
import type { UserProfile } from "../../types";

export type RecoveryEventType =
  | "RESTAURANT_CLOSED"
  | "DISH_UNAVAILABLE"
  | "PRICE_CHANGED"
  | "CONFIRMATION_EXPIRED"
  | "PAYMENT_FAILED"
  | "PAYMENT_UNKNOWN"
  | "AI_PROVIDER_UNAVAILABLE";

export interface RecoveryPlan {
  id: string;
  event_type: RecoveryEventType;
  entity_id: string;
  classification: "AUTO_TECHNICAL_RECOVERY" | "USER_APPROVAL_REQUIRED";
  action_taken: string;
  options: Array<{
    option_id: string;
    label: string;
    detail: string;
    requires_confirmation: boolean;
    dish_id?: string;
    price_inr?: number;
  }>;
  status: string;
  created_at: string;
}

/**
 * GenieRescue: Event-driven recovery engine.
 * Distinguishes safe technical fallbacks from user-approved business changes
 * (never auto-modifies carts or blindly retries uncertain payments).
 */
export async function handleRecoveryEvent(
  user: UserProfile,
  input: {
    event_type: RecoveryEventType;
    entity_id: string;
    detail?: string;
  }
): Promise<RecoveryPlan> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  const id = `recov_${crypto.randomUUID().slice(0, 10)}`;

  let classification: RecoveryPlan["classification"] = "USER_APPROVAL_REQUIRED";
  let actionTaken = "Generated safe recovery options awaiting your approval.";
  const options: RecoveryPlan["options"] = [];

  if (input.event_type === "AI_PROVIDER_UNAVAILABLE") {
    classification = "AUTO_TECHNICAL_RECOVERY";
    actionTaken = "Automatically switched to deterministic EN/HI/Hinglish/TE planner fallback.";
    options.push({
      option_id: "continue_deterministic",
      label: "Continue with Deterministic Kernel Planner",
      detail: "Zero-downtime fallback active with identical safety guardrails.",
      requires_confirmation: false,
    });
  } else if (input.event_type === "PAYMENT_UNKNOWN") {
    actionTaken =
      "Halted duplicate charge risk. Querying authoritative payment status before any retry.";
    options.push({
      option_id: "reconcile_payment",
      label: "Check Authoritative Payment Status",
      detail: "Uses existing idempotency key to avoid duplicate charges.",
      requires_confirmation: false,
    });
  } else if (input.event_type === "CONFIRMATION_EXPIRED") {
    actionTaken = "Stale checkout lease invalidated; generate a fresh SHA-256 preview lease.";
    options.push({
      option_id: "refresh_preview",
      label: "Refresh Checkout Preview & Lease",
      detail: "Re-verifies live prices, availability, and cart hash.",
      requires_confirmation: true,
    });
  } else if (input.event_type === "DISH_UNAVAILABLE" || input.event_type === "RESTAURANT_CLOSED") {
    const subs = input.entity_id.startsWith("dish_")
      ? await findSafeSubstitutes(user, input.entity_id, { limit: 3 })
      : { substitutes: [] };
    for (const s of subs.substitutes) {
      options.push({
        option_id: `sub_${s.dish_id}`,
        label: `Replace with ${s.name} (₹${s.price_inr})`,
        detail: `${s.restaurant_name} • ${s.reason}`,
        requires_confirmation: true,
        dish_id: s.dish_id,
        price_inr: s.price_inr,
      });
    }
    if (options.length === 0) {
      options.push({
        option_id: "explore_open",
        label: "Browse Open Safe Restaurants",
        detail: "Find available alternatives matching your dietary and allergen rules.",
        requires_confirmation: false,
      });
    }
  } else {
    options.push({
      option_id: "review_cart",
      label: "Review Updated Cart & Retry",
      detail: input.detail || "Re-check live pricing and availability.",
      requires_confirmation: true,
    });
  }

  await db.run(
    `INSERT INTO recovery_events (
      id, user_id, event_type, entity_id, severity, auto_recovered,
      action_taken, options_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      user.id,
      input.event_type,
      input.entity_id,
      classification === "AUTO_TECHNICAL_RECOVERY" ? "LOW" : "HIGH",
      classification === "AUTO_TECHNICAL_RECOVERY" ? 1 : 0,
      actionTaken,
      JSON.stringify(options),
      classification === "AUTO_TECHNICAL_RECOVERY" ? "RESOLVED" : "AWAITING_USER",
      now,
    ]
  );

  return {
    id,
    event_type: input.event_type,
    entity_id: input.entity_id,
    classification,
    action_taken: actionTaken,
    options,
    status: classification === "AUTO_TECHNICAL_RECOVERY" ? "RESOLVED" : "AWAITING_USER",
    created_at: now,
  };
}

export async function listRecoveryEvents(userId: string, limit = 15) {
  const db = await ensureDatabaseReady();
  return db.all<{
    id: string;
    event_type: string;
    entity_id: string;
    severity: string;
    auto_recovered: number;
    action_taken: string;
    options_json: string;
    status: string;
    created_at: string;
  }>("SELECT * FROM recovery_events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?", [
    userId,
    limit,
  ]);
}
