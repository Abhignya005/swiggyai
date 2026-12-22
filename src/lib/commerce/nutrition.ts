import { ensureDatabaseReady, withTransaction } from "../db";

export interface NutritionRecord {
  dish_id: string;
  serving_size_grams: number | null;
  calories_kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fibre_g: number | null;
  sodium_mg: number | null;
  serving_basis: string;
  source: string;
  verification_status: "VERIFIED_COMPOSITION" | "ESTIMATED_SYNTHETIC" | "UNKNOWN";
  uncertainty_note: string;
}

const MACRO_TEMPLATES: Array<{ match: RegExp; g: number; cal: number; p: number; c: number; f: number; fib: number; na: number }> = [
  { match: /paneer|kofta|kaju/i, g: 300, cal: 480, p: 20, c: 28, f: 32, fib: 4, na: 680 },
  { match: /dal|rajma|chana|khichdi/i, g: 320, cal: 340, p: 15, c: 48, f: 9, fib: 10, na: 520 },
  { match: /biryani|pulao|fried rice/i, g: 380, cal: 560, p: 18, c: 76, f: 18, fib: 4, na: 790 },
  { match: /dosa|idli|chilla/i, g: 240, cal: 290, p: 9, c: 49, f: 6, fib: 5, na: 430 },
  { match: /pizza|pasta|naan|paratha|bhature/i, g: 260, cal: 520, p: 14, c: 64, f: 22, fib: 3, na: 740 },
  { match: /tofu|buddha|thai|curry/i, g: 330, cal: 390, p: 17, c: 34, f: 19, fib: 7, na: 590 },
  { match: /chicken|mutton|prawn|fish|crab/i, g: 320, cal: 470, p: 32, c: 16, f: 26, fib: 2, na: 710 },
  { match: /egg|anda|omelette/i, g: 200, cal: 280, p: 16, c: 6, f: 20, fib: 1, na: 420 },
  { match: /lassi|gulab jamun|kulfi/i, g: 200, cal: 260, p: 6, c: 38, f: 9, fib: 0.5, na: 120 },
  { match: /platter|feast|bucket/i, g: 1800, cal: 3200, p: 110, c: 380, f: 135, fib: 24, na: 3900 },
];

/**
 * Seeds clearly-labeled ESTIMATED_SYNTHETIC nutrition metadata (never fabricated by LLM!).
 * ~10% of dishes intentionally remain UNKNOWN so uncertainty handling is exercised honestly.
 */
export async function seedDishNutrition(): Promise<{ seeded: number; unknown_left: number }> {
  const db = await ensureDatabaseReady();
  const dishes = await db.all<{ id: string; name: string }>(`SELECT id, name FROM dishes`);
  const now = new Date().toISOString();

  const knownRows: Array<{ id: string; m: (typeof MACRO_TEMPLATES)[number] }> = [];
  let unknownLeft = 0;

  for (let i = 0; i < dishes.length; i++) {
    const d = dishes[i];
    if (i % 10 === 9) {
      unknownLeft++;
      continue; // Intentionally leave 10% unknown to surface honest uncertainty
    }
    const tpl = MACRO_TEMPLATES.find((t) => t.match.test(d.name)) ?? {
      match: /.*/,
      g: 280,
      cal: 360,
      p: 12,
      c: 44,
      f: 14,
      fib: 4,
      na: 540,
    };
    knownRows.push({ id: d.id, m: tpl });
  }

  await withTransaction(async (tx) => {
    const BATCH = 120;
    for (let i = 0; i < knownRows.length; i += BATCH) {
      const slice = knownRows.slice(i, i + BATCH);
      const placeholders = slice
        .map(() => `(?, ?, ?, ?, ?, ?, ?, ?, '1 serving', 'twiggy_composition_est_v1', 'ESTIMATED_SYNTHETIC', ?)`)
        .join(", ");
      const params: Array<string | number> = [];
      for (const row of slice) {
        params.push(
          row.id,
          row.m.g,
          row.m.cal,
          row.m.p,
          row.m.c,
          row.m.f,
          row.m.fib,
          row.m.na,
          now
        );
      }
      await tx.run(
        `INSERT INTO dish_nutrition (
          dish_id, serving_size_grams, calories_kcal, protein_g, carbs_g, fat_g,
          fibre_g, sodium_mg, serving_basis, source, verification_status, updated_at
        ) VALUES ${placeholders}
        ON CONFLICT (dish_id) DO NOTHING`,
        params
      );
    }
  });

  return { seeded: knownRows.length, unknown_left: unknownLeft };
}

export async function getDishNutrition(dishId: string): Promise<NutritionRecord> {
  const db = await ensureDatabaseReady();
  const row = await db.get<{
    dish_id: string;
    serving_size_grams: number | null;
    calories_kcal: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
    fibre_g: number | null;
    sodium_mg: number | null;
    serving_basis: string;
    source: string;
    verification_status: NutritionRecord["verification_status"];
  }>(`SELECT * FROM dish_nutrition WHERE dish_id = ?`, [dishId]);

  if (!row) {
    return {
      dish_id: dishId,
      serving_size_grams: null,
      calories_kcal: null,
      protein_g: null,
      carbs_g: null,
      fat_g: null,
      fibre_g: null,
      sodium_mg: null,
      serving_basis: "unknown",
      source: "unavailable",
      verification_status: "UNKNOWN",
      uncertainty_note: "Nutrition information has not been verified for this dish (not guessed by LLM).",
    };
  }

  return {
    ...row,
    uncertainty_note:
      row.verification_status === "VERIFIED_COMPOSITION"
        ? "Merchant-verified serving nutrition (informational only; not medical advice)."
        : "Synthetic composition estimate for demonstration — verify with merchant for medical diets.",
  };
}

