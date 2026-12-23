import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { createPersistentGoal, extractDeepGoal, listUserGoals, updateGoalStatus } from "@/lib/cognitive/goals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const goals = await listUserGoals(user.id);
  return NextResponse.json({ goals });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({ query: z.string().min(1).max(600) }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const extracted = extractDeepGoal(parsed.data.query);
  const goal = await createPersistentGoal(user.id, extracted);
  return NextResponse.json({ goal, extracted }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    goal_id: z.string().min(1),
    status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED", "EXPIRED"]),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const updated = await updateGoalStatus(user.id, parsed.data.goal_id, parsed.data.status);
  return NextResponse.json({ updated });
}
