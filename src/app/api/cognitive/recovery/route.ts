import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { handleRecoveryEvent, listRecoveryEvents } from "@/lib/cognitive/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const recSchema = z.object({
  event_type: z.enum([
    "RESTAURANT_CLOSED",
    "DISH_UNAVAILABLE",
    "PRICE_CHANGED",
    "CONFIRMATION_EXPIRED",
    "PAYMENT_FAILED",
    "PAYMENT_UNKNOWN",
    "AI_PROVIDER_UNAVAILABLE",
  ]),
  entity_id: z.string().min(1).max(80),
  detail: z.string().max(300).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const events = await listRecoveryEvents(user.id, 15);
  return NextResponse.json({ events });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = recSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const plan = await handleRecoveryEvent(user, parsed.data);
  return NextResponse.json({ plan }, { status: 201 });
}

