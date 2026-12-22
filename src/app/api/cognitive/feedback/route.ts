import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { listFeedbackHistory, submitFoodFeedback } from "@/lib/cognitive/learning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fbSchema = z.object({
  dish_id: z.string().nullable().optional(),
  restaurant_id: z.string().nullable().optional(),
  dish_name: z.string().max(120).optional(),
  taste_rating: z.number().int().min(1).max(5),
  spice_fit: z.enum(["TOO_MILD", "JUST_RIGHT", "TOO_SPICY"]).optional(),
  portion_fit: z.enum(["TOO_SMALL", "JUST_RIGHT", "TOO_LARGE"]).optional(),
  price_fit: z.enum(["GREAT_VALUE", "FAIR", "EXPENSIVE"]).optional(),
  would_reorder: z.boolean().optional(),
  notes: z.string().max(300).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const history = await listFeedbackHistory(user.id, 20);
  return NextResponse.json({ history });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = fbSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const result = await submitFoodFeedback({ user_id: user.id, ...parsed.data });
  return NextResponse.json(result, { status: result.saved ? 201 : 200 });
}

