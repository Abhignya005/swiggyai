import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { solveBrainGameChallenge } from "@/lib/commerce/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const solveSchema = z.object({
  challenge_id: z.string().min(1).max(64),
  answer: z.string().max(120),
  moves: z.coerce.number().int().min(1).max(200).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = solveSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const result = await solveBrainGameChallenge(user, parsed.data);
  return NextResponse.json(result, { status: 200 });
}
