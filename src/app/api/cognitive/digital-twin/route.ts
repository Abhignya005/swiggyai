import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { simulateDigitalTwin } from "@/lib/cognitive/digital-twin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  title: z.string().max(120).optional(),
  household_size: z.number().int().min(1).max(12).default(1),
  orders_per_week: z.number().min(0).max(28).default(4),
  avg_order_inr: z.number().min(50).max(5000).default(280),
  home_cook_meal_inr: z.number().min(20).max(2000).default(90),
  monthly_budget_inr: z.number().min(500).max(100000).default(6000),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  const result = await simulateDigitalTwin(user.id, parsed.data);
  return NextResponse.json({ scenario: result }, { status: 201 });
}
