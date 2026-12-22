import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  getTasteProfile,
  listTasteEvidence,
  resetTasteProfile,
  updateTasteProfile,
} from "@/lib/cognitive/taste-twin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  sweetness: z.number().min(0).max(1).optional(),
  spiciness: z.number().min(0).max(1).optional(),
  sourness: z.number().min(0).max(1).optional(),
  saltiness: z.number().min(0).max(1).optional(),
  crunchiness: z.number().min(0).max(1).optional(),
  creaminess: z.number().min(0).max(1).optional(),
  familiarity_vs_novelty: z.number().min(0).max(1).optional(),
  portion_preference: z.enum(["LIGHT", "REGULAR", "HEARTY"]).optional(),
  budget_comfort_inr: z.number().int().min(50).max(10000).optional(),
  preferred_cuisines: z.array(z.string().max(40)).max(12).optional(),
  preferred_ingredients: z.array(z.string().max(40)).max(15).optional(),
  disliked_ingredients: z.array(z.string().max(40)).max(15).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const [profile, evidence] = await Promise.all([
    getTasteProfile(user.id),
    listTasteEvidence(user.id, 15),
  ]);
  return NextResponse.json({ profile, evidence });
}

export async function PATCH(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const profile = await updateTasteProfile(user.id, {
    ...parsed.data,
    source_type: "EXPLICIT",
    source_ref: "taste_dashboard",
  });
  return NextResponse.json({ profile });
}

export async function DELETE(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const profile = await resetTasteProfile(user.id);
  return NextResponse.json({ reset: true, profile });
}

