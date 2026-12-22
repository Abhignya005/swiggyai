import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import {
  listNotifications,
  markNotificationRead,
  upsertNotificationSubscription,
} from "@/lib/commerce/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const subSchema = z.object({
  action: z.enum(["subscribe", "mark_read"]).default("subscribe"),
  notification_id: z.string().optional(),
  event_type: z
    .enum([
      "RESTAURANT_REOPEN",
      "DISH_AVAILABLE",
      "PRICE_CHANGE",
      "BUDGET_THRESHOLD",
      "MEAL_REMINDER",
      "ORDER_STATUS",
    ])
    .optional(),
  target_id: z.string().max(64).optional(),
  enabled: z.boolean().optional(),
  cooldown_minutes: z.number().int().min(5).max(1440).optional(),
  quiet_start_hour: z.number().int().min(0).max(23).optional(),
  quiet_end_hour: z.number().int().min(0).max(23).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json(await listNotifications(user));
}

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = subSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  if (parsed.data.action === "mark_read" && parsed.data.notification_id) {
    return NextResponse.json(await markNotificationRead(user, parsed.data.notification_id));
  }
  if (!parsed.data.event_type) {
    return NextResponse.json({ error: "EVENT_TYPE_REQUIRED" }, { status: 400 });
  }
  return NextResponse.json(
    await upsertNotificationSubscription(user, {
      event_type: parsed.data.event_type,
      target_id: parsed.data.target_id,
      enabled: parsed.data.enabled,
      cooldown_minutes: parsed.data.cooldown_minutes,
      quiet_start_hour: parsed.data.quiet_start_hour,
      quiet_end_hour: parsed.data.quiet_end_hour,
    }),
    { status: 201 }
  );
}

