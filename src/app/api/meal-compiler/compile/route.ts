import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { compileMealRequest } from "@/lib/v6/meal-compiler";
import { createDecisionReceipt } from "@/lib/v6/decision-receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  prompt: z.string().min(3).max(500),
  budget_inr: z.coerce.number().int().min(50).max(50000).optional(),
  people: z.coerce.number().int().min(1).max(25).optional(),
  city: z.string().max(60).optional(),
  max_eta_mins: z.coerce.number().int().min(10).max(180).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const compilation = await compileMealRequest(user, parsed.data.prompt, {
    budget_inr: parsed.data.budget_inr,
    people: parsed.data.people,
    city: parsed.data.city,
    max_eta_mins: parsed.data.max_eta_mins,
  });
  const receipt = createDecisionReceipt({
    user_id: user.id,
    decision_type: "COMPILATION",
    compilation,
    selected_plan: compilation.plans[0] ?? null,
  });

  return NextResponse.json({ compilation, receipt });
}

