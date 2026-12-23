import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, updateUserProfile } from "@/lib/commerce/kernel";
import { normalizeAllergenList } from "@/lib/policy/engine";
import { ALL_DIET_PREFERENCES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  diet_preference: z.enum(ALL_DIET_PREFERENCES as [string, ...string[]]).optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  default_city: z.string().trim().min(1).max(60).optional(),
  delivery_address: z.string().trim().max(300).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  monthly_budget_inr: z.coerce.number().int().min(1).max(1_000_000).optional(),
  budget: z.coerce.number().int().min(1).max(1_000_000).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const normalizedPatch = {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.diet_preference !== undefined
        ? { diet_preference: parsed.data.diet_preference }
        : {}),
      ...(parsed.data.default_city !== undefined
        ? { default_city: parsed.data.default_city }
        : {}),
      ...(parsed.data.delivery_address !== undefined || parsed.data.address !== undefined
        ? { delivery_address: parsed.data.delivery_address ?? parsed.data.address ?? null }
        : {}),
      ...(parsed.data.monthly_budget_inr !== undefined || parsed.data.budget !== undefined
        ? { monthly_budget_inr: parsed.data.monthly_budget_inr ?? parsed.data.budget }
        : {}),
      ...(parsed.data.allergens !== undefined
        ? { allergens: normalizeAllergenList(parsed.data.allergens) }
        : {}),
    };
    const updated = await updateUserProfile(user.id, normalizedPatch as never);
    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

