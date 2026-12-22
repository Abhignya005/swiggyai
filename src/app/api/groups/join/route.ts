import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { joinOrderGroup } from "@/lib/commerce/groups";
import { ALL_ALLERGEN_TAGS, ALL_DIET_PREFERENCES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  invite_code: z.string().min(4).max(20),
  display_name: z.string().max(50).optional(),
  diet_preference: z.enum(ALL_DIET_PREFERENCES as [string, ...string[]]).optional(),
  allergens: z.array(z.enum(ALL_ALLERGEN_TAGS as [string, ...string[]])).optional(),
  individual_budget_inr: z.number().min(0).max(50000).optional(),
  preferred_cuisine: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const out = await joinOrderGroup(user, parsed.data as never);
    return NextResponse.json(out, { status: 200 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "GROUP_JOIN_FAILED";
    return NextResponse.json({ error: code }, { status: code === "GROUP_NOT_FOUND" ? 404 : 409 });
  }
}

