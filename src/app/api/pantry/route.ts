import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  deletePantryItem,
  listPantryItems,
  recommendPantryRecipes,
  upsertPantryItem,
} from "@/lib/cognitive/pantry";
import { analyzeMealSustainability } from "@/lib/cognitive/sustainability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const itemSchema = z.object({
  name: z.string().min(1).max(80),
  quantity: z.number().min(0.1).max(1000).optional(),
  unit: z.string().max(24).optional(),
  storage_location: z.string().max(32).optional(),
  expires_at: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const [items, recipeRecs, sustainability] = await Promise.all([
    listPantryItems(user.id),
    recommendPantryRecipes(user),
    analyzeMealSustainability(user, 1),
  ]);
  return NextResponse.json({
    items,
    recipes: recipeRecs.recipes,
    expiring_soon: recipeRecs.expiring_soon,
    shopping_list: recipeRecs.shopping_list,
    sustainability,
  });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = itemSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const item = await upsertPantryItem(user.id, parsed.data);
  return NextResponse.json({ item }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "MISSING_ID" }, { status: 400 });
  const deleted = await deletePantryItem(user.id, id);
  return NextResponse.json({ deleted });
}

