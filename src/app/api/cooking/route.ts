import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { advanceCookingStep, startOrGetCookingSession } from "@/lib/lifestyle/cooking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    action: z.enum(["start", "advance"]).default("start"),
    recipe_id: z.string().optional(),
    servings: z.number().int().min(1).max(12).optional(),
    session_id: z.string().optional(),
    direction: z.enum(["NEXT", "PREV"]).optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });

  if (parsed.data.action === "advance" && parsed.data.session_id) {
    const res = await advanceCookingStep(user.id, parsed.data.session_id, parsed.data.direction || "NEXT");
    return NextResponse.json({ progress: res });
  }
  const session = await startOrGetCookingSession(user.id, parsed.data.recipe_id || "rec_paneer_capsicum_bowl", parsed.data.servings);
  if (!session) return NextResponse.json({ error: "RECIPE_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ session });
}
