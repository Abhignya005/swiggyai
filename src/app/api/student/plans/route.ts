import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { createStudentBudgetPlan } from "@/lib/lifestyle/student";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    total_budget_inr: z.number().int().min(100).max(50000),
    days_remaining: z.number().int().min(1).max(31),
    mess_meals_per_day: z.number().int().min(0).max(3).optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  const plan = await createStudentBudgetPlan(user, parsed.data);
  return NextResponse.json({ plan }, { status: 201 });
}
