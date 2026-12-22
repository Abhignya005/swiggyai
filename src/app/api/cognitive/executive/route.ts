import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getWorkingMemory, resetWorkingMemory } from "@/lib/cognitive/core/attention";
import { runCognitiveExecutive } from "@/lib/cognitive/core/executive";
import { isFeatureEnabled } from "@/lib/cognitive/policies/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execSchema = z.object({
  query: z.string().min(1).max(1200),
  session_id: z.string().max(64).optional(),
  explicit_mood: z.string().max(40).optional(),
  meal_occasion: z.string().max(40).optional(),
  budget_inr: z.number().int().min(50).max(50000).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const working = await getWorkingMemory(user.id, url.searchParams.get("session_id") || "default");
  return NextResponse.json({ working_memory: working });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isFeatureEnabled("ENABLE_COGNITIVE_CORE")) {
    return NextResponse.json({ error: "FEATURE_DISABLED" }, { status: 403 });
  }
  const parsed = execSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const res = await runCognitiveExecutive({
    request_id: `creq_${crypto.randomUUID().slice(0, 10)}`,
    user,
    query: parsed.data.query,
    session_id: parsed.data.session_id,
    explicit_mood: parsed.data.explicit_mood,
    meal_occasion: parsed.data.meal_occasion,
    budget_inr: parsed.data.budget_inr,
    deadline_ms: 15_000,
    max_tool_calls: 6,
    max_retries: 2,
    max_cost_usd: 0.05,
  });
  return NextResponse.json(res);
}

export async function DELETE(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const working = await resetWorkingMemory(user.id, url.searchParams.get("session_id") || "default");
  return NextResponse.json({ reset: true, working_memory: working });
}

