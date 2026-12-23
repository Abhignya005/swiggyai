import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getCulinaryPassport, logCulinaryExperience } from "@/lib/lifestyle/passport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json(await getCulinaryPassport(user.id));
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    cuisine: z.string().min(1).max(60),
    dish_name: z.string().min(1).max(100),
    region: z.string().max(60).optional(),
    notes: z.string().max(300).optional(),
    rating: z.number().int().min(1).max(5).optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const exp = await logCulinaryExperience(user.id, parsed.data);
  return NextResponse.json({ experience: exp }, { status: 201 });
}
