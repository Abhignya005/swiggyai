import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";
import type { UserProfile } from "../types";

export type NotificationEventType =
  | "RESTAURANT_REOPEN"
  | "DISH_AVAILABLE"
  | "PRICE_CHANGE"
  | "BUDGET_THRESHOLD"
  | "MEAL_REMINDER"
  | "ORDER_STATUS";

function isInQuietHours(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

export async function listNotifications(user: UserProfile) {
  const db = await ensureDatabaseReady();
  const [subs, inbox] = await Promise.all([
    db.all<Record<string, unknown>>(
      `SELECT * FROM notification_subscriptions WHERE user_id = ? ORDER BY created_at DESC`,
      [user.id]
    ),
    db.all<Record<string, unknown>>(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`,
      [user.id]
    ),
  ]);
  return {
    subscriptions: subs,
    notifications: inbox,
    unread_count: inbox.filter((n) => !n.is_read).length,
  };
}

export async function upsertNotificationSubscription(
  user: UserProfile,
  input: {
    event_type: NotificationEventType;
    target_id?: string | null;
    enabled?: boolean;
    cooldown_minutes?: number;
    quiet_start_hour?: number;
    quiet_end_hour?: number;
    timezone?: string;
  }
) {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  const id = `sub_${crypto.randomUUID().slice(0, 10)}`;
  const targetId = input.target_id ?? "global";
  const enabled = input.enabled !== false;

  await db.run(
    `INSERT INTO notification_subscriptions (
      id, user_id, event_type, target_id, channel, enabled,
      cooldown_minutes, quiet_start_hour, quiet_end_hour, timezone, created_at
    ) VALUES (?, ?, ?, ?, 'IN_APP', ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, event_type, target_id) DO UPDATE SET
      enabled = excluded.enabled,
      cooldown_minutes = excluded.cooldown_minutes,
      quiet_start_hour = excluded.quiet_start_hour,
      quiet_end_hour = excluded.quiet_end_hour,
      timezone = excluded.timezone`,
    [
      id,
      user.id,
      input.event_type,
      targetId,
      enabled ? 1 : 0,
      Math.max(5, input.cooldown_minutes ?? 60),
      Math.max(0, Math.min(23, input.quiet_start_hour ?? 22)),
      Math.max(0, Math.min(23, input.quiet_end_hour ?? 7)),
      input.timezone || "Asia/Kolkata",
      now,
    ]
  );

  return { ok: true, id, event_type: input.event_type, target_id: targetId, enabled };
}

/**
 * Emits a deduplicated, cooldown- & quiet-hour-aware in-app notification.
 * Never places orders or modifies carts.
 */
export async function emitNotificationIfAllowed(input: {
  user_id: string;
  event_type: NotificationEventType;
  dedup_key: string;
  title: string;
  body: string;
  current_hour_local?: number;
  metadata?: Record<string, unknown>;
}): Promise<{ delivered: boolean; reason?: string }> {
  const db = await ensureDatabaseReady();
  const sub = await db.get<{
    id: string;
    enabled: number;
    cooldown_minutes: number;
    quiet_start_hour: number;
    quiet_end_hour: number;
    last_sent_at: string | null;
  }>(
    `SELECT * FROM notification_subscriptions
     WHERE user_id = ? AND event_type = ? AND enabled = 1 LIMIT 1`,
    [input.user_id, input.event_type]
  );
  if (!sub) return { delivered: false, reason: "NO_OPT_IN_SUBSCRIPTION" };

  const hour = input.current_hour_local ?? new Date().getHours();
  if (isInQuietHours(hour, sub.quiet_start_hour, sub.quiet_end_hour)) {
    return { delivered: false, reason: "QUIET_HOURS" };
  }

  if (sub.last_sent_at) {
    const minsAgo = (Date.now() - new Date(sub.last_sent_at).getTime()) / 60_000;
    if (minsAgo < sub.cooldown_minutes) {
      return { delivered: false, reason: "COOLDOWN_ACTIVE" };
    }
  }

  const now = new Date().toISOString();
  const res = await db.run(
    `INSERT INTO notifications (id, user_id, event_type, dedup_key, title, body, metadata_json, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
     ON CONFLICT (dedup_key) DO NOTHING`,
    [
      `ntf_${crypto.randomUUID().slice(0, 10)}`,
      input.user_id,
      input.event_type,
      input.dedup_key,
      input.title.slice(0, 120),
      input.body.slice(0, 400),
      JSON.stringify(input.metadata ?? {}),
      now,
    ]
  );
  if (res.changes === 0) return { delivered: false, reason: "DEDUPLICATED" };

  await db.run(`UPDATE notification_subscriptions SET last_sent_at = ? WHERE id = ?`, [
    now,
    sub.id,
  ]);
  return { delivered: true };
}

export async function markNotificationRead(user: UserProfile, notificationId: string) {
  const db = await ensureDatabaseReady();
  await db.run(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, [
    notificationId,
    user.id,
  ]);
  return { ok: true };
}

