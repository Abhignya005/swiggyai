import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { compileMealRequest } from "@/lib/v6/meal-compiler";
import { createDecisionReceipt } from "@/lib/v6/decision-receipt";
import { runBoundedNegotiation } from "@/lib/v6/negotiator";
import { generateReverseOffers } from "@/lib/v6/reverse-marketplace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const challengeSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(500)
    .optional()
    .default(
      "I need dinner for four people under ₹800. One person wants Jain food, everyone likes spicy meals, and I don't want hidden delivery charges."
    ),
  budget_inr: z.coerce.number().int().min(100).max(50000).optional(),
  people: z.coerce.number().int().min(1).max(25).optional(),
  city: z.string().max(60).optional(),
});

/**
 * POST /api/v6/dinner-challenge
 * Flagship end-to-end V6 pipeline:
 * Understand -> Compile -> Discover -> Compose -> Reverse Marketplace ->
 * AI-to-AI Negotiation -> True Cost Compare -> Quality Check -> Decision Receipt
 */
export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = challengeSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const overrides = {
    budget_inr: parsed.data.budget_inr,
    people: parsed.data.people,
    city: parsed.data.city,
  };

  const startedAt = Date.now();
  const negotiation = await runBoundedNegotiation(user, parsed.data.prompt, overrides);
  const marketplace = await generateReverseOffers(user, parsed.data.prompt, overrides);
  const compilation = marketplace.compilation;
  const selectedPlan = negotiation.selected_offer?.plan ?? compilation.plans[0] ?? null;

  const receipt = createDecisionReceipt({
    user_id: user.id,
    decision_type: "CHALLENGE",
    compilation,
    selected_plan: selectedPlan,
  });

  return NextResponse.json({
    lifecycle: [
      "Understand",
      "Compile",
      "Discover",
      "Compose",
      "Negotiate",
      "Compare",
      "Verify",
      "Receipt",
    ],
    duration_ms: Date.now() - startedAt,
    simulated: true,
    prompt: parsed.data.prompt,
    compilation,
    marketplace_offers: marketplace.offers,
    negotiation,
    receipt,
    requires_user_approval: true,
  });
}

