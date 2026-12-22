import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  generateMealPlan,
  listMealPlans,
  toggleMealPlanEntryLock,
} from "@/lib/cognitive/lifestyle/planner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  plan_type: z.enum(["DAILY", "WEEKLY"]).default("DAILY"),
  daily_budget_inr: z.number().int().min(100).max(10000).default(500),
  people_count: z.number().int().min(1).max(8).optional(),
  cuisine_hint: z.string().max(80).optional(),
});

const patchSchema = z.object({
  plan_id: z.string().min(1),
  day_index: z.number().int().min(1).max(7),
  slot: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const plans = await listMealPlans(user.id);
  return NextResponse.json({ plans });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const plan = await generateMealPlan(user, parsed.data);
  return NextResponse.json({ plan }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const updated = await toggleMealPlanEntryLock(
    user.id,
    parsed.data.plan_id,
    parsed.data.day_index,
    parsed.data.slot
  );
  if (!updated) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ plan: updated });
}

