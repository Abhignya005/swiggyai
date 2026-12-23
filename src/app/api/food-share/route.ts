import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { createSurplusListing, listSurplusFoodListings, reserveSurplusMeals } from "@/lib/lifestyle/food-share";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ listings: await listSurplusFoodListings("AVAILABLE") });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    action: z.enum(["list", "reserve"]),
    restaurant_id: z.string().optional(),
    title: z.string().optional(),
    quantity_meals: z.number().int().min(1).max(500),
    collect_before: z.string().optional(),
    listing_id: z.string().optional(),
    organization_id: z.string().optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });

  if (parsed.data.action === "reserve") {
    const res = await reserveSurplusMeals(user, {
      listing_id: parsed.data.listing_id || "",
      organization_id: parsed.data.organization_id || "",
      quantity_meals: parsed.data.quantity_meals,
    });
    return NextResponse.json(res, { status: res.ok ? 200 : 403 });
  }
  const res = await createSurplusListing(user, {
    restaurant_id: parsed.data.restaurant_id || user.merchant_restaurant_id || "",
    title: parsed.data.title || "Surplus Meal Batch",
    quantity_meals: parsed.data.quantity_meals,
    collect_before: parsed.data.collect_before || new Date(Date.now() + 3 * 3600_000).toISOString(),
  });
  return NextResponse.json(res, { status: res.ok ? 201 : 403 });
}
