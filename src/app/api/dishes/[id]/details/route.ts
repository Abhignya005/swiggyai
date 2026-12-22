import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { getDishNutrition } from "@/lib/commerce/nutrition";
import { evaluateDishIngredientGraph } from "@/lib/policy/ingredient-graph";
import { explainDishRecommendation } from "@/lib/commerce/explainer";
import { findSafeSubstitutes } from "@/lib/commerce/substitutes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;

  try {
    const [nutrition, ingredient_graph, explanation, substitutes] = await Promise.all([
      getDishNutrition(id),
      evaluateDishIngredientGraph(id, user.allergens, user.strict_allergy_mode),
      explainDishRecommendation(user, id),
      findSafeSubstitutes(user, id, { limit: 4 }),
    ]);
    return NextResponse.json({
      dish_id: id,
      nutrition,
      ingredient_graph,
      explanation,
      substitutes: substitutes.substitutes,
      substitution_requires_approval: true,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : "NOT_FOUND";
    return NextResponse.json({ error: code }, { status: 404 });
  }
}

