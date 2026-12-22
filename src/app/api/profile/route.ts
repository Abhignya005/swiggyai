import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, updateUserProfile } from "@/lib/commerce/kernel";
import { ALL_ALLERGEN_TAGS, ALL_DIET_PREFERENCES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  diet_preference: z.enum(ALL_DIET_PREFERENCES as [string, ...string[]]).optional(),
  allergens: z.array(z.enum(ALL_ALLERGEN_TAGS as [string, ...string[]])).optional(),
  default_city: z.string().min(1).max(60).optional(),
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
    const updated = await updateUserProfile(user.id, parsed.data as never);
    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

