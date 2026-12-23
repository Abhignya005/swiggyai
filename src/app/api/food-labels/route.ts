import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { analyzeAndSaveFoodLabel } from "@/lib/lifestyle/label-scanner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    product_name: z.string().min(1).max(100),
    label_text: z.string().min(1).max(2000),
    serving_size: z.string().max(40).optional(),
    save: z.boolean().optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const label = await analyzeAndSaveFoodLabel(user.id, parsed.data);
  return NextResponse.json({ label });
}
