import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { findSimilarByFoodDna } from "@/lib/v6/food-dna";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  query: z.string().min(2).max(160),
  less_spicy: z.boolean().optional(),
  cheaper: z.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(8).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const data = await findSimilarByFoodDna(user, parsed.data);
  return NextResponse.json(data);
}

