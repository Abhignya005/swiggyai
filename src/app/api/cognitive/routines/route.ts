import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  createUserRoutineReminder,
  detectAndListRoutines,
} from "@/lib/cognitive/anticipation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routineSchema = z.object({
  label: z.string().min(1).max(120),
  day_of_week: z.string().default("FRIDAY"),
  meal_slot: z.string().default("DINNER"),
  typical_budget_inr: z.number().int().min(50).max(10000).default(250),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const data = await detectAndListRoutines(user.id);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = routineSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const routine = await createUserRoutineReminder(user.id, parsed.data);
  return NextResponse.json({ routine }, { status: 201 });
}

