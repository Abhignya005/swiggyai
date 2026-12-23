import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { normalizeIngredientAlias } from "../../policy/ingredient-graph";
import { screenCognitivePayload } from "../../security/immune-system";

export interface ScannedLabelRecord {
  id: string;
  product_name: string;
  ingredients: string[];
  allergen_statements: string[];
  potential_aliases: string[];
  serving_size: string;
  uncertainty_note: string;
  security_flagged: boolean;
}

/**
 * GenieLabel: Packaged-food ingredient & allergen label scanner.
 * Treats OCR text as untrusted and never certifies a product allergen-free.
 */
export async function analyzeAndSaveFoodLabel(
  userId: string,
  input: {
    product_name: string;
    label_text: string;
    serving_size?: string;
    save?: boolean;
  }
): Promise<ScannedLabelRecord> {
  const scan = await screenCognitivePayload({
    user_id: userId,
    surface: "OCR_TEXT",
    text: input.label_text,
  });

  const clean = scan.sanitized_text;
  const ingredients = clean
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 25);

  const allergenStatements: string[] = [];
  if (/peanut|groundnut|moongphali/i.test(clean)) allergenStatements.push("Possible PEANUTS reference");
  if (/milk|dairy|whey|casein|butter|ghee|paneer/i.test(clean)) allergenStatements.push("Possible DAIRY reference");
  if (/wheat|gluten|maida|atta/i.test(clean)) allergenStatements.push("Possible GLUTEN reference");
  if (/soy|soya/i.test(clean)) allergenStatements.push("Possible SOY reference");
  if (/cashew|almond|pistachio|walnut|tree\s*nut/i.test(clean)) allergenStatements.push("Possible TREE_NUTS reference");

  const potentialAliases = Array.from(
    new Set(
      ingredients
        .map((i) => normalizeIngredientAlias(i))
        .filter((x): x is string => Boolean(x))
    )
  );

  const id = `lbl_${crypto.randomUUID().slice(0, 10)}`;
  const uncertaintyNote =
    "Scanned label text cannot guarantee a product is allergen-free. Always inspect the physical package.";

  if (input.save) {
    const db = await ensureDatabaseReady();
    await db.run(
      `INSERT INTO scanned_food_labels (
        id, user_id, product_name, ingredients_json, allergen_statements_json,
        nutrition_json, serving_size, uncertainty_note, security_flagged, created_at
      ) VALUES (?, ?, ?, ?, ?, '{}', ?, ?, ?, ?)`,
      [
        id,
        userId,
        input.product_name.slice(0, 100),
        JSON.stringify(ingredients),
        JSON.stringify(allergenStatements),
        input.serving_size || "unknown",
        uncertaintyNote,
        scan.decision !== "ALLOW" ? 1 : 0,
        new Date().toISOString(),
      ]
    );
  }

  return {
    id,
    product_name: input.product_name,
    ingredients,
    allergen_statements: allergenStatements,
    potential_aliases: potentialAliases,
    serving_size: input.serving_size || "unknown",
    uncertainty_note: uncertaintyNote,
    security_flagged: scan.decision !== "ALLOW",
  };
}
