import { NextResponse } from "next/server";
import { canManageRestaurant } from "@/lib/auth/rbac";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getMerchantIntelligence } from "@/lib/cognitive/merchant-intelligence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const url = new URL(request.url);
  const restId = url.searchParams.get("restaurant_id") || user.merchant_restaurant_id || "rest_001";
  if (!canManageRestaurant(user, restId)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const report = await getMerchantIntelligence(restId);
  if (!report) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ intelligence: report });
}

