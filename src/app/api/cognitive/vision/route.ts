import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { analyzeVisionUpload } from "@/lib/cognitive/perception/vision";
import { isFeatureEnabled } from "@/lib/cognitive/policies/feature-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const visionSchema = z.object({
  mode: z.enum(["FOOD_PHOTO", "MENU_SCAN", "INGREDIENT_LABEL", "RECEIPT"]),
  mime_type: z.enum(["image/jpeg", "image/png", "image/webp"]).default("image/jpeg"),
  base64_data: z.string().max(7_000_000).optional(),
  ocr_or_caption_hint: z.string().max(1000).optional(),
  filename: z.string().max(160).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isFeatureEnabled("ENABLE_GENIE_VISION")) {
    return NextResponse.json({ error: "FEATURE_DISABLED" }, { status: 403 });
  }
  const parsed = visionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const result = await analyzeVisionUpload(user, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "VISION_FAILED" },
      { status: 400 }
    );
  }
}

