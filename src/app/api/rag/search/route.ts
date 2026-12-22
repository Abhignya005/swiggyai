import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { getWeatherCondition } from "@/lib/commerce/kernel";
import { hybridSearchDishes } from "@/lib/rag/hybrid";
import { normalizeMultilingualQuery } from "@/lib/i18n/multilingual";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const sp = new URL(request.url).searchParams;
  const rawQuery = sp.get("q") || sp.get("query") || "";
  if (!rawQuery.trim()) {
    return NextResponse.json({ error: "QUERY_REQUIRED" }, { status: 400 });
  }
  const mlq = normalizeMultilingualQuery(rawQuery);
  const weather = await getWeatherCondition();
  const modeParam = sp.get("mode");
  const mode =
    modeParam === "keyword" || modeParam === "vector" || modeParam === "hybrid"
      ? modeParam
      : "hybrid";

  const res = await hybridSearchDishes(user, {
    query: mlq.normalized,
    city: sp.get("city") || undefined,
    max_price_inr: sp.get("max_price_inr") ? Number(sp.get("max_price_inr")) : undefined,
    open_only: sp.get("open_only") !== "false",
    limit: sp.get("limit") ? Number(sp.get("limit")) : 15,
    mode,
    weather_condition: weather,
  });

  return NextResponse.json({
    detected_language: mlq.language,
    ...res,
  });
}

