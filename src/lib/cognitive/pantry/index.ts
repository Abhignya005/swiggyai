import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { normalizeIngredientAlias } from "../../policy/ingredient-graph";
import type { UserProfile } from "../../types";

export interface PantryItem {
  id: string;
  user_id: string;
  name: string;
  canonical_ingredient_id: string | null;
  quantity: number;
  unit: string;
  storage_location: string;
  purchased_at: string | null;
  expires_at: string | null;
  status: "AVAILABLE" | "LOW" | "USED";
  source: string;
  updated_at: string;
}

export interface RecipeRecommendation {
  id: string;
  name: string;
  cuisine: string;
  diet_tag: string;
  prep_mins: number;
  servings: number;
  matched_ingredients: string[];
  missing_ingredients: string[];
  match_ratio: number;
  instructions: string[];
  source_license: string;
}

const CURATED_RECIPES = [
  {
    id: "rec_paneer_capsicum_bowl",
    name: "Jain Paneer & Capsicum Rice Bowl",
    cuisine: "North Indian",
    diet_tag: "JAIN",
    prep_mins: 20,
    servings: 2,
    ingredients: [
      { name: "rice", qty: "1 cup", optional: 0 },
      { name: "paneer", qty: "200 g", optional: 0 },
      { name: "capsicum", qty: "1 medium", optional: 0 },
      { name: "tomato", qty: "2 medium", optional: 1 },
      { name: "cumin", qty: "1 tsp", optional: 1 },
    ],
    instructions: [
      "Cook basmati rice until fluffy.",
      "Sauté diced capsicum and paneer cubes with cumin and tomato puree (no onion/garlic).",
      "Serve warm over rice.",
    ],
    allergens: ["DAIRY"],
  },
  {
    id: "rec_veg_pulao",
    name: "Fragrant Vegetable Pulao",
    cuisine: "North Indian",
    diet_tag: "JAIN",
    prep_mins: 25,
    servings: 2,
    ingredients: [
      { name: "rice", qty: "1.5 cups", optional: 0 },
      { name: "peas", qty: "1/2 cup", optional: 0 },
      { name: "carrot", qty: "1 diced", optional: 1 },
      { name: "ghee", qty: "1 tbsp", optional: 1 },
    ],
    instructions: [
      "Rinse rice and soak for 15 minutes.",
      "Temper spices, sauté vegetables, and simmer with water until tender.",
    ],
    allergens: ["DAIRY"],
  },
  {
    id: "rec_masala_dal_khichdi",
    name: "Comfort Moong Dal Khichdi",
    cuisine: "Indian Comfort",
    diet_tag: "JAIN",
    prep_mins: 20,
    servings: 2,
    ingredients: [
      { name: "rice", qty: "1 cup", optional: 0 },
      { name: "moong dal", qty: "1/2 cup", optional: 0 },
      { name: "turmeric", qty: "1/2 tsp", optional: 1 },
    ],
    instructions: [
      "Pressure-cook rinsed rice and yellow moong dal with turmeric and salt.",
      "Finish with a mild cumin tempering.",
    ],
    allergens: [],
  },
  {
    id: "rec_tofu_stir_fry",
    name: "Vegan Crispy Tofu & Pepper Stir-Fry",
    cuisine: "Asian",
    diet_tag: "VEGAN",
    prep_mins: 18,
    servings: 2,
    ingredients: [
      { name: "tofu", qty: "200 g", optional: 0 },
      { name: "capsicum", qty: "1 sliced", optional: 0 },
      { name: "soy sauce", qty: "1 tbsp", optional: 0 },
      { name: "rice", qty: "1 cup", optional: 1 },
    ],
    instructions: [
      "Pan-sear tofu cubes until golden.",
      "Toss with sliced capsicum and soy sauce; serve with steamed rice.",
    ],
    allergens: ["SOY"],
  },
];

export async function ensureCuratedRecipes(): Promise<void> {
  const db = await ensureDatabaseReady();
  const count = await db.get<{ cnt: number | string }>("SELECT COUNT(*) AS cnt FROM recipes");
  if (Number(count?.cnt ?? 0) > 0) return;

  const now = new Date().toISOString();
  for (const r of CURATED_RECIPES) {
    await db.run(
      `INSERT INTO recipes (id, name, cuisine, diet_tag, prep_mins, servings, instructions_json, dietary_meta_json, allergens_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
      [
        r.id,
        r.name,
        r.cuisine,
        r.diet_tag,
        r.prep_mins,
        r.servings,
        JSON.stringify(r.instructions),
        JSON.stringify({ jain_compatible: r.diet_tag === "JAIN" }),
        JSON.stringify(r.allergens),
        now,
      ]
    );
    for (let i = 0; i < r.ingredients.length; i++) {
      const ing = r.ingredients[i];
      await db.run(
        `INSERT INTO recipe_ingredients (id, recipe_id, ingredient_name, canonical_ingredient_id, quantity_text, is_optional)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [`${r.id}_ing_${i}`, r.id, ing.name, normalizeIngredientAlias(ing.name), ing.qty, ing.optional]
      );
    }
  }
}

export async function listPantryItems(userId: string): Promise<PantryItem[]> {
  const db = await ensureDatabaseReady();
  return db.all<PantryItem>(
    "SELECT * FROM pantry_items WHERE user_id = ? AND status != 'USED' ORDER BY updated_at DESC",
    [userId]
  );
}

export async function upsertPantryItem(
  userId: string,
  input: {
    name: string;
    quantity?: number;
    unit?: string;
    storage_location?: string;
    expires_at?: string | null;
    source?: string;
  }
): Promise<PantryItem> {
  const db = await ensureDatabaseReady();
  const cleanName = input.name.trim().toLowerCase();
  const existing = await db.get<PantryItem>(
    "SELECT * FROM pantry_items WHERE user_id = ? AND LOWER(name) = ? AND status != 'USED'",
    [userId, cleanName]
  );
  const now = new Date().toISOString();
  if (existing) {
    const nextQty = input.quantity ?? existing.quantity;
    await db.run(
      "UPDATE pantry_items SET quantity = ?, unit = ?, expires_at = ?, updated_at = ? WHERE id = ? AND user_id = ?",
      [nextQty, input.unit || existing.unit, input.expires_at ?? existing.expires_at, now, existing.id, userId]
    );
    return (await db.get<PantryItem>("SELECT * FROM pantry_items WHERE id = ?", [existing.id]))!;
  }

  const id = `pan_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO pantry_items (
      id, user_id, name, canonical_ingredient_id, quantity, unit,
      storage_location, purchased_at, expires_at, status, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', ?, ?)`,
    [
      id,
      userId,
      input.name.trim(),
      normalizeIngredientAlias(cleanName),
      input.quantity ?? 1,
      input.unit || "unit",
      input.storage_location || "PANTRY",
      now.slice(0, 10),
      input.expires_at ?? null,
      input.source || "MANUAL",
      now,
    ]
  );
  return (await db.get<PantryItem>("SELECT * FROM pantry_items WHERE id = ?", [id]))!;
}

export async function deletePantryItem(userId: string, itemId: string): Promise<number> {
  const db = await ensureDatabaseReady();
  const res = await db.run("DELETE FROM pantry_items WHERE id = ? AND user_id = ?", [itemId, userId]);
  return res.changes;
}

export async function recommendPantryRecipes(
  user: UserProfile
): Promise<{ recipes: RecipeRecommendation[]; expiring_soon: PantryItem[]; shopping_list: string[] }> {
  await ensureCuratedRecipes();
  const db = await ensureDatabaseReady();
  const pantry = await listPantryItems(user.id);
  const pantryNames = new Set(pantry.map((p) => p.name.trim().toLowerCase()));

  const soonCutoff = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const expiringSoon = pantry.filter((p) => p.expires_at && p.expires_at <= soonCutoff);

  const recipeRows = await db.all<{
    id: string;
    name: string;
    cuisine: string;
    diet_tag: string;
    prep_mins: number;
    servings: number;
    instructions_json: string;
    allergens_json: string;
    source_license: string;
  }>("SELECT * FROM recipes");

  const recommendations: RecipeRecommendation[] = [];
  const shoppingSet = new Set<string>();

  for (const r of recipeRows) {
    const allergens = JSON.parse(r.allergens_json || "[]") as string[];
    if (user.allergens.some((a) => allergens.includes(a))) continue;
    if (user.diet_preference === "JAIN" && r.diet_tag !== "JAIN") continue;
    if (user.diet_preference === "VEGAN" && r.diet_tag !== "VEGAN") continue;

    const ings = await db.all<{ ingredient_name: string; quantity_text: string; is_optional: number }>(
      "SELECT ingredient_name, quantity_text, is_optional FROM recipe_ingredients WHERE recipe_id = ?",
      [r.id]
    );

    const matched: string[] = [];
    const missing: string[] = [];
    for (const ing of ings) {
      const lower = ing.ingredient_name.toLowerCase();
      const has = Array.from(pantryNames).some((p) => p.includes(lower) || lower.includes(p));
      if (has) matched.push(ing.ingredient_name);
      else if (!ing.is_optional) {
        missing.push(`${ing.ingredient_name} (${ing.quantity_text})`);
        shoppingSet.add(ing.ingredient_name);
      }
    }

    const reqCount = Math.max(1, ings.filter((i) => !i.is_optional).length);
    recommendations.push({
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      diet_tag: r.diet_tag,
      prep_mins: r.prep_mins,
      servings: r.servings,
      matched_ingredients: matched,
      missing_ingredients: missing,
      match_ratio: Number((matched.length / reqCount).toFixed(2)),
      instructions: JSON.parse(r.instructions_json || "[]"),
      source_license: r.source_license,
    });
  }

  recommendations.sort((a, b) => b.match_ratio - a.match_ratio);
  return {
    recipes: recommendations,
    expiring_soon: expiringSoon,
    shopping_list: Array.from(shoppingSet),
  };
}

