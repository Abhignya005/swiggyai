import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { createBrainGameChallenge } from "@/lib/commerce/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const typeSchema = z.enum(["scramble", "math", "trivia", "memory"]);

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const rawType = new URL(request.url).searchParams.get("type") || "scramble";
  const parsed = typeSchema.safeParse(rawType);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_GAME_TYPE", message: "Choose scramble, math, trivia, or memory." },
      { status: 400 }
    );
  }

  const challenge = await createBrainGameChallenge(user, parsed.data);
  return NextResponse.json({ challenge });
}
