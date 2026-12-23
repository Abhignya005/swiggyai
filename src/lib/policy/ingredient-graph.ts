import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import type { AllergenTag } from "../types";

export type GraphSafetyState =
  | "CONFIRMED_PRESENT"
  | "CONFIRMED_ABSENT"
  | "POSSIBLE_OR_UNKNOWN";

export interface IngredientCheckResult {
  allergen: string;
  state: GraphSafetyState;
  matched_ingredients: string[];
  cross_contamination_warning: boolean;
  reason: string;
}

const CANONICAL_INGREDIENTS: Array<{
  id: string;
  name: string;
  category: string;
  is_jain_safe: boolean;
  is_vegan_safe: boolean;
  is_root_veg: boolean;
  is_onion_garlic: boolean;
  aliases: string[];
  allergens: Array<{ id: AllergenTag; relation: "CONFIRMED_PRESENT" | "CROSS_CONTAMINATION" }>;
}> = [
  { id: "ing_peanut", name: "peanut", category: "legume_nut", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["groundnut", "singdana", "moongfali", "satay", "chikki"], allergens: [{ id: "PEANUTS", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_cashew", name: "cashew", category: "tree_nut", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["kaju", "cashewnut"], allergens: [{ id: "TREE_NUTS", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_almond", name: "almond", category: "tree_nut", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["badam"], allergens: [{ id: "TREE_NUTS", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_pistachio", name: "pistachio", category: "tree_nut", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["pista"], allergens: [{ id: "TREE_NUTS", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_milk", name: "milk", category: "dairy", is_jain_safe: true, is_vegan_safe: false, is_root_veg: false, is_onion_garlic: false, aliases: ["paneer", "ghee", "butter", "cream", "malai", "curd", "yogurt", "raita", "lassi", "cheese", "khoya", "mawa", "mozzarella", "parmesan"], allergens: [{ id: "DAIRY", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_wheat", name: "wheat", category: "grain", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["maida", "naan", "roti", "paratha", "kulcha", "bhatura", "pasta", "noodle", "noodles", "pita", "bread", "sourdough", "atta"], allergens: [{ id: "GLUTEN", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_prawn", name: "prawn", category: "seafood", is_jain_safe: false, is_vegan_safe: false, is_root_veg: false, is_onion_garlic: false, aliases: ["shrimp", "crab", "lobster", "shellfish", "clam", "mussel"], allergens: [{ id: "SHELLFISH", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_soy", name: "soy", category: "legume", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["soya", "tofu", "edamame", "teriyaki", "miso", "soy sauce"], allergens: [{ id: "SOY", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_egg", name: "egg", category: "animal_protein", is_jain_safe: false, is_vegan_safe: false, is_root_veg: false, is_onion_garlic: false, aliases: ["anda", "omelette", "mayo", "mayonnaise"], allergens: [{ id: "EGG", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_sesame", name: "sesame", category: "seed", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["til", "tahini", "hummus"], allergens: [{ id: "SESAME", relation: "CONFIRMED_PRESENT" }] },
  { id: "ing_onion", name: "onion", category: "allium", is_jain_safe: false, is_vegan_safe: true, is_root_veg: true, is_onion_garlic: true, aliases: ["pyaaz", "shallot", "shallots", "spring onion"], allergens: [] },
  { id: "ing_garlic", name: "garlic", category: "allium", is_jain_safe: false, is_vegan_safe: true, is_root_veg: true, is_onion_garlic: true, aliases: ["lahsun", "lehsun"], allergens: [] },
  { id: "ing_potato", name: "potato", category: "root_veg", is_jain_safe: false, is_vegan_safe: true, is_root_veg: true, is_onion_garlic: false, aliases: ["aloo", "sweet potato"], allergens: [] },
  { id: "ing_carrot", name: "carrot", category: "root_veg", is_jain_safe: false, is_vegan_safe: true, is_root_veg: true, is_onion_garlic: false, aliases: ["gajar"], allergens: [] },
  { id: "ing_rice", name: "rice", category: "grain", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["basmati", "jasmine rice", "quinoa"], allergens: [] },
  { id: "ing_lentil", name: "lentil", category: "legume", is_jain_safe: true, is_vegan_safe: true, is_root_veg: false, is_onion_garlic: false, aliases: ["dal", "moong", "chana", "rajma", "chickpea"], allergens: [] },
];

const ALLERGEN_DESCRIPTIONS: Record<AllergenTag, string> = {
  PEANUTS: "High-severity peanut / groundnut allergen (anaphylaxis risk).",
  TREE_NUTS: "Cashew, almond, pistachio, and tree-nut family allergen.",
  DAIRY: "Milk proteins & lactose (paneer, ghee, butter, cream, curd).",
  GLUTEN: "Wheat / maida gluten-containing cereals.",
  SHELLFISH: "Crustacean shellfish (prawns, shrimp, crab, lobster).",
  SOY: "Soybean, tofu, edamame, soy sauce.",
  EGG: "Hen egg and egg-derived sauces (mayonnaise).",
  SESAME: "Sesame seeds, til, tahini.",
};

const ALIAS_LOOKUP = new Map<string, string>();
for (const ing of CANONICAL_INGREDIENTS) {
  ALIAS_LOOKUP.set(ing.name.toLowerCase(), ing.id);
  for (const a of ing.aliases) {
    ALIAS_LOOKUP.set(a.toLowerCase(), ing.id);
  }
}

export function normalizeIngredientAlias(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  return ALIAS_LOOKUP.get(key) ?? null;
}

export function extractIngredientIdsFromText(text: string): string[] {
  const lower = text
    .toLowerCase()
    .replace(/\b(?:no|without|zero|free\s+of)[-\s]+[a-z]+\b/gi, " ")
    .replace(/\b[a-z]+[-\s]?free\b/gi, " ");
  const found = new Set<string>();
  for (const [alias, ingId] of ALIAS_LOOKUP.entries()) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}s?\\b`, "i").test(lower)) {
      found.add(ingId);
    }
  }
  return Array.from(found);
}

/**
 * Seeds the relational Ingredient Knowledge Graph & links all dishes idempotently.
 */
export async function seedIngredientKnowledgeGraph(): Promise<{
  ingredients: number;
  aliases: number;
  allergen_edges: number;
  dish_links: number;
}> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();

  const dishes = await db.all<{
    id: string;
    name: string;
    sanitized_description: string;
    allergens_json: string;
    contains_onion_garlic: number;
    contains_root_veg: number;
  }>(`SELECT id, name, sanitized_description, allergens_json, contains_onion_garlic, contains_root_veg FROM dishes`);

  let aliasCount = 0;
  let edgeCount = 0;
  let linkCount = 0;

  await withTransaction(async (tx) => {
    for (const [algId, note] of Object.entries(ALLERGEN_DESCRIPTIONS)) {
      await tx.run(
        `INSERT INTO allergen_entities (id, name, severity_note) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET severity_note = excluded.severity_note`,
        [algId, algId, note]
      );
    }

    for (const ing of CANONICAL_INGREDIENTS) {
      await tx.run(
        `INSERT INTO ingredients (
          id, canonical_name, category, is_jain_safe, is_vegan_safe,
          is_root_veg, is_onion_garlic, verification_status, source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'VERIFIED', 'twiggy_graph_v1', ?)
        ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at`,
        [
          ing.id,
          ing.name,
          ing.category,
          ing.is_jain_safe ? 1 : 0,
          ing.is_vegan_safe ? 1 : 0,
          ing.is_root_veg ? 1 : 0,
          ing.is_onion_garlic ? 1 : 0,
          now,
        ]
      );

      for (const alias of ing.aliases) {
        aliasCount++;
        await tx.run(
          `INSERT INTO ingredient_aliases (alias, ingredient_id) VALUES (?, ?)
           ON CONFLICT (alias) DO UPDATE SET ingredient_id = excluded.ingredient_id`,
          [alias.toLowerCase(), ing.id]
        );
      }

      for (const edge of ing.allergens) {
        edgeCount++;
        await tx.run(
          `INSERT INTO ingredient_allergen_edges (
            id, ingredient_id, allergen_id, relation_type, confidence, source
          ) VALUES (?, ?, ?, ?, 1.0, 'twiggy_graph_v1')
          ON CONFLICT (ingredient_id, allergen_id) DO UPDATE SET relation_type = excluded.relation_type`,
          [`edge_${ing.id}_${edge.id}`, ing.id, edge.id, edge.relation]
        );
      }
    }

    const linksToInsert: Array<{ dishId: string; ingId: string; rel: "CONTAINS" | "TRACE_CROSS_CONTAM" }> = [];
    const allergenToDefaultIng: Record<string, string> = {
      PEANUTS: "ing_peanut",
      TREE_NUTS: "ing_cashew",
      DAIRY: "ing_milk",
      GLUTEN: "ing_wheat",
      SHELLFISH: "ing_prawn",
      SOY: "ing_soy",
      EGG: "ing_egg",
      SESAME: "ing_sesame",
    };

    for (const d of dishes) {
      const ingSet = new Set(extractIngredientIdsFromText(`${d.name} ${d.sanitized_description}`));
      const declaredAllergens = JSON.parse(d.allergens_json || "[]") as string[];
      for (const a of declaredAllergens) {
        if (allergenToDefaultIng[a]) ingSet.add(allergenToDefaultIng[a]);
      }
      if (d.contains_onion_garlic) ingSet.add("ing_onion");
      if (d.contains_root_veg) ingSet.add("ing_potato");

      for (const ingId of ingSet) {
        linksToInsert.push({ dishId: d.id, ingId, rel: "CONTAINS" });
      }
    }

    const BATCH = 150;
    for (let i = 0; i < linksToInsert.length; i += BATCH) {
      const slice = linksToInsert.slice(i, i + BATCH);
      const placeholders = slice.map(() => `(?, ?, ?, ?, 'ESTIMATED', 'twiggy_graph_v1')`).join(", ");
      const params: Array<string> = [];
      for (const l of slice) {
        params.push(`di_${l.dishId}_${l.ingId}`, l.dishId, l.ingId, l.rel);
      }
      await tx.run(
        `INSERT INTO dish_ingredients (id, dish_id, ingredient_id, relation, verification_status, source)
         VALUES ${placeholders}
         ON CONFLICT (dish_id, ingredient_id) DO NOTHING`,
        params
      );
      linkCount += slice.length;
    }
  });

  return {
    ingredients: CANONICAL_INGREDIENTS.length,
    aliases: aliasCount,
    allergen_edges: edgeCount,
    dish_links: linkCount,
  };
}

/**
 * Queries the Ingredient Knowledge Graph for a dish against a user's allergens.
 * Distinguishes CONFIRMED_PRESENT, CONFIRMED_ABSENT, and POSSIBLE_OR_UNKNOWN.
 * Never treats missing metadata as proof of medical safety!
 */
export async function evaluateDishIngredientGraph(
  dishId: string,
  userAllergens: string[],
  strictAllergyMode = false
): Promise<{
  ingredients: Array<{ name: string; category: string; verification_status: string; relation: string }>;
  allergen_checks: IngredientCheckResult[];
  has_unknown_uncertainty: boolean;
}> {
  const db = await ensureDatabaseReady();

  const ingRows = await db.all<{
    ingredient_id: string;
    canonical_name: string;
    category: string;
    verification_status: string;
    relation: string;
  }>(
    `SELECT di.ingredient_id, i.canonical_name, i.category, di.verification_status, di.relation
     FROM dish_ingredients di
     INNER JOIN ingredients i ON i.id = di.ingredient_id
     WHERE di.dish_id = ?`,
    [dishId]
  );

  const edgeRows = await db.all<{
    ingredient_id: string;
    allergen_id: AllergenTag;
    relation_type: string;
  }>(
    `SELECT e.ingredient_id, e.allergen_id, e.relation_type
     FROM ingredient_allergen_edges e
     INNER JOIN dish_ingredients di ON di.ingredient_id = e.ingredient_id
     WHERE di.dish_id = ?`,
    [dishId]
  );

  const checks: IngredientCheckResult[] = [];
  let hasUnknown = ingRows.length === 0;

  for (const allergen of userAllergens) {
    const matchingEdges = edgeRows.filter((e) => e.allergen_id === allergen);
    if (matchingEdges.length > 0) {
      const matchedNames = ingRows
        .filter((ir) => matchingEdges.some((me) => me.ingredient_id === ir.ingredient_id))
        .map((ir) => ir.canonical_name);
      const isCross = matchingEdges.some((e) => e.relation_type === "CROSS_CONTAMINATION");
      checks.push({
        allergen,
        state: "CONFIRMED_PRESENT",
        matched_ingredients: Array.from(new Set(matchedNames)),
        cross_contamination_warning: isCross,
        reason: `Ingredient graph confirms ${allergen} via ${Array.from(new Set(matchedNames)).join(", ")}.`,
      });
    } else if (ingRows.length === 0 || strictAllergyMode || !ALLERGEN_DESCRIPTIONS[allergen as AllergenTag]) {
      hasUnknown = true;
      checks.push({
        allergen,
        state: "POSSIBLE_OR_UNKNOWN",
        matched_ingredients: [],
        cross_contamination_warning: true,
        reason: !ALLERGEN_DESCRIPTIONS[allergen as AllergenTag]
          ? `Custom allergen '${allergen}' is checked against dish names & descriptions, but is not yet tracked in the structured ingredient graph.`
          : ingRows.length === 0
            ? `No verified ingredient graph entries exist for this dish; cannot guarantee absence of ${allergen}.`
            : `Strict allergy mode: vendor cross-contamination for ${allergen} is not certified absent.`,
      });
    } else {
      checks.push({
        allergen,
        state: "CONFIRMED_ABSENT",
        matched_ingredients: [],
        cross_contamination_warning: false,
        reason: `No linked ingredients contain ${allergen} (informational only; not medical advice).`,
      });
    }
  }

  return {
    ingredients: ingRows.map((r) => ({
      name: r.canonical_name,
      category: r.category,
      verification_status: r.verification_status,
      relation: r.relation,
    })),
    allergen_checks: checks,
    has_unknown_uncertainty: hasUnknown,
  };
}

export async function linkMerchantDishIngredient(input: {
  dish_id: string;
  ingredient_name: string;
  relation?: "CONTAINS" | "TRACE_CROSS_CONTAM" | "EXCLUDED";
}): Promise<{ linked: boolean; ingredient_id: string }> {
  const db = await ensureDatabaseReady();
  const normId = normalizeIngredientAlias(input.ingredient_name);
  if (!normId) {
    const id = `ing_custom_${crypto.createHash("sha1").update(input.ingredient_name.toLowerCase()).digest("hex").slice(0, 8)}`;
    await db.run(
      `INSERT INTO ingredients (id, canonical_name, category, is_jain_safe, is_vegan_safe, is_root_veg, is_onion_garlic, verification_status, source, updated_at)
       VALUES (?, ?, 'merchant_added', 1, 1, 0, 0, 'UNKNOWN', 'merchant', ?)
       ON CONFLICT (id) DO NOTHING`,
      [id, input.ingredient_name.trim().toLowerCase(), new Date().toISOString()]
    );
    await db.run(
      `INSERT INTO dish_ingredients (id, dish_id, ingredient_id, relation, verification_status, source)
       VALUES (?, ?, ?, ?, 'UNKNOWN', 'merchant')
       ON CONFLICT (dish_id, ingredient_id) DO UPDATE SET relation = excluded.relation`,
      [`di_${input.dish_id}_${id}`, input.dish_id, id, input.relation ?? "CONTAINS"]
    );
    return { linked: true, ingredient_id: id };
  }

  await db.run(
    `INSERT INTO dish_ingredients (id, dish_id, ingredient_id, relation, verification_status, source)
     VALUES (?, ?, ?, ?, 'VERIFIED', 'merchant')
     ON CONFLICT (dish_id, ingredient_id) DO UPDATE SET relation = excluded.relation, verification_status = 'VERIFIED'`,
    [`di_${input.dish_id}_${normId}`, input.dish_id, normId, input.relation ?? "CONTAINS"]
  );
  return { linked: true, ingredient_id: normId };
}

