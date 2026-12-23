import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { createFoodEvent, listUserEvents } from "@/lib/lifestyle/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ events: await listUserEvents(user.id) });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    name: z.string().min(1).max(100),
    event_type: z.string().max(40).optional(),
    event_date: z.string().min(1),
    guest_count: z.number().int().min(2).max(200),
    total_budget_inr: z.number().int().min(300).max(200000),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  const event = await createFoodEvent(user, parsed.data);
  return NextResponse.json({ event }, { status: 201 });
}
