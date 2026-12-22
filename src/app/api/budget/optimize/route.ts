import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { getWeatherCondition } from "@/lib/commerce/kernel";
import { optimizeMealBudget } from "@/lib/commerce/budget-optimizer";
import { hybridSearchDishes } from "@/lib/rag/hybrid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  budget_inr: z.number().min(80).max(25000),
  city: z.string().optional(),
  query: z.string().optional().default("meal"),
  people_count: z.number().int().min(1).max(12).optional().default(1),
});

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  const weather = await getWeatherCondition();
  const rag = await hybridSearchDishes(user, {
    query: parsed.data.query,
    city: parsed.data.city || user.default_city,
    max_price_inr: parsed.data.budget_inr,
    open_only: true,
    limit: 50,
    weather_condition: weather,
  });

  const opt = optimizeMealBudget({
    candidates: rag.results.map((r) => ({
      id: r.dish_id,
      restaurant_id: r.restaurant_id,
      restaurant_name: r.restaurant_name,
      name: r.name,
      category: r.category,
      price_inr: r.price_inr,
      diet_tag: r.diet_tag,
      is_bestseller: r.reason_codes.includes("BESTSELLER"),
    })),
    budget_inr: parsed.data.budget_inr,
    people_count: parsed.data.people_count,
    weather_condition: weather,
  });

  return NextResponse.json({ weather_condition: weather, ...opt });
}

