import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getUserConsent, updateUserConsent } from "@/lib/cognitive/core/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const consentPatchSchema = z.object({
  taste_learning: z.boolean().optional(),
  episodic_memory: z.boolean().optional(),
  contextual_recommendations: z.boolean().optional(),
  weather_context: z.boolean().optional(),
  location_context: z.boolean().optional(),
  mood_awareness: z.boolean().optional(),
  image_retention: z.boolean().optional(),
  pantry_history: z.boolean().optional(),
  routine_recognition: z.boolean().optional(),
  proactive_suggestions: z.boolean().optional(),
  feedback_learning: z.boolean().optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const consent = await getUserConsent(user.id);
  return NextResponse.json({ consent });
}

export async function PATCH(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = consentPatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const consent = await updateUserConsent(user.id, parsed.data);
  return NextResponse.json({ consent });
}

