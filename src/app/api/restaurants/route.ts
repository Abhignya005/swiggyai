import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, searchRestaurants } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const sp = new URL(request.url).searchParams;
  try {
    const res = await searchRestaurants(
      user,
      {
        city: sp.get("city") || undefined,
        cuisine: sp.get("cuisine") || undefined,
        diet: (sp.get("diet") as never) || undefined,
        max_price_tier: sp.get("max_price_tier") ? Number(sp.get("max_price_tier")) : undefined,
        max_avg_cost_inr: sp.get("max_avg_cost_inr") ? Number(sp.get("max_avg_cost_inr")) : undefined,
        min_rating: sp.get("min_rating") ? Number(sp.get("min_rating")) : undefined,
        open_only: sp.get("open_only") === "true",
        max_eta_mins: sp.get("max_eta_mins") ? Number(sp.get("max_eta_mins")) : undefined,
        query: sp.get("query") || undefined,
        limit: sp.get("limit") ? Number(sp.get("limit")) : 40,
      },
      "rest"
    );
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

