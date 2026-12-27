import { ensureDatabaseReady } from "../db";
import { getMenu, searchRestaurants } from "../commerce/kernel";
import { getDishImage } from "../ui/food-images";
import type { SanitizedDishView, UserProfile } from "../types";

export type DnaProvenance = "DATASET_DERIVED" | "MODEL_ESTIMATED" | "MERCHANT_DECLARED" | "UNKNOWN";

export interface FoodDnaVector {
  spice: number;      // 0..100
  sweetness: number;  // 0..100
  richness: number;   // 0..100
  smokiness: number;  // 0..100
  crunchiness: number;// 0..100
  creaminess: number; // 0..100
  saltiness: number;  // 0..100
  tanginess: number;  // 0..100
}

export interface FoodDnaFingerprint {
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  category: string;
  price_inr: number;
  image: string;
  diet_tag: string;
  is_jain_compatible: boolean;
  spice_level: string;
  vector: FoodDnaVector;
  provenance: Record<keyof FoodDnaVector, DnaProvenance>;
  cooking_method: string;
  note: string;
}

const SPICE_MAP: Record<string, number> = {
  MILD: 22,
  MEDIUM: 52,
  SPICY: 78,
  EXTRA_SPICY: 94,
};

/**
 * GenieFoodDNA — Builds a transparent taste fingerprint for any catalog dish
 * with explicit provenance (never presented as laboratory measurements).
 */
export function buildFoodDna(
  dish: SanitizedDishView,
  restaurantName: string
): FoodDnaFingerprint {
  const hay = `${dish.name} ${dish.category} ${dish.description}`.toLowerCase();
  const spice = SPICE_MAP[dish.spice_level] ?? 45;
  const sweetness = /gulab|jamun|dessert|sweet|lassi|mango|kulfi|cake|chocolate|honey/i.test(hay)
    ? 86
    : /butter|makhani|malai|korma/i.test(hay)
      ? 42
      : 18;
  const richness = /butter|makhani|biryani|malai|korma|cheese|cream|alfredo|paneer|paratha|feast|platter/i.test(hay)
    ? 82
    : /salad|soup|idli|quinoa|steam|tadka/i.test(hay)
      ? 26
      : 54;
  const smokiness = /tikka|tandoori|grilled|smok|char|bbq|kebab|wood[-\s]?fired|dum/i.test(hay)
    ? 78
    : 22;
  const crunchiness = /crispy|dosa|fried|manchurian|puff|samosa|puri|roast|crunch|noodle/i.test(hay)
    ? 76
    : /dal|curry|soup|khichdi|lassi|ice cream/i.test(hay)
      ? 16
      : 42;
  const creaminess = /cream|malai|butter|cheese|alfredo|lassi|raita|curd|kulfi|paneer/i.test(hay)
    ? 80
    : 24;
  const saltiness = /biryani|curry|naan|pizza|noodle|fried rice|sambar|dosa|chaat/i.test(hay)
    ? 60
    : /dessert|sweet|lassi|juice/i.test(hay)
      ? 14
      : 48;
  const tanginess = /goan|tamarind|lemon|tomato|chaat|sambar|thai|lime|achari|pickle/i.test(hay)
    ? 72
    : 28;

  const cooking_method = /tandoori|tikka|kebab/i.test(hay)
    ? "Tandoor / Grilled"
    : /biryani|dum/i.test(hay)
      ? "Slow Dum"
      : /fried|crispy|hakka|wok/i.test(hay)
        ? "Stir-Fry / Crisp"
        : /steam|idli/i.test(hay)
          ? "Steamed"
          : /wood[-\s]?fired|baked|pizza/i.test(hay)
            ? "Baked"
            : "Simmered / Prepared";

  return {
    dish_id: dish.id,
    dish_name: dish.name,
    restaurant_id: dish.restaurant_id,
    restaurant_name: restaurantName,
    category: dish.category,
    price_inr: dish.price_inr,
    image: getDishImage(dish.name, dish.category),
    diet_tag: dish.diet_tag,
    is_jain_compatible: dish.is_jain_compatible,
    spice_level: dish.spice_level,
    vector: {
      spice,
      sweetness,
      richness,
      smokiness,
      crunchiness,
      creaminess,
      saltiness,
      tanginess,
    },
    provenance: {
      spice: "DATASET_DERIVED",
      sweetness: "MODEL_ESTIMATED",
      richness: "MODEL_ESTIMATED",
      smokiness: "MODEL_ESTIMATED",
      crunchiness: "MODEL_ESTIMATED",
      creaminess: "MODEL_ESTIMATED",
      saltiness: "MODEL_ESTIMATED",
      tanginess: "MODEL_ESTIMATED",
    },
    cooking_method,
    note: "Taste profile is heuristic/estimated from catalog attributes — never overrides mandatory diet or allergen rules.",
  };
}

export function cosineSimilarityDna(a: FoodDnaVector, b: FoodDnaVector): number {
  const keys: Array<keyof FoodDnaVector> = [
    "spice",
    "sweetness",
    "richness",
    "smokiness",
    "crunchiness",
    "creaminess",
    "saltiness",
    "tanginess",
  ];
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const k of keys) {
    dot += a[k] * b[k];
    normA += a[k] * a[k];
    normB += b[k] * b[k];
  }
  if (normA === 0 || normB === 0) return 0;
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
}

export async function findSimilarByFoodDna(
  user: UserProfile,
  input: {
    query: string;
    less_spicy?: boolean;
    cheaper?: boolean;
    limit?: number;
  }
): Promise<{
  reference: FoodDnaFingerprint | null;
  matches: Array<FoodDnaFingerprint & { similarity: number; reason: string }>;
}> {
  await ensureDatabaseReady();
  const rests = await searchRestaurants(
    user,
    { city: user.default_city, open_only: true, limit: 8 },
    "chat"
  );

  const pool: FoodDnaFingerprint[] = [];
  for (const r of rests.restaurants) {
    const menu = await getMenu(user, { restaurant_id: r.id, include_blocked: false }, "chat");
    for (const d of menu.dishes) {
      if (d.guardrail_status !== "ALLOWED") continue;
      pool.push(buildFoodDna(d, r.name));
    }
  }

  const qLower = input.query.toLowerCase();
  const reference =
    pool.find((p) => p.dish_name.toLowerCase().includes(qLower)) ??
    pool.find((p) => qLower.split(/\s+/).some((t) => t.length > 3 && p.dish_name.toLowerCase().includes(t))) ??
    pool[0] ??
    null;

  if (!reference) return { reference: null, matches: [] };

  const targetVec: FoodDnaVector = {
    ...reference.vector,
    ...(input.less_spicy ? { spice: Math.max(10, reference.vector.spice - 35) } : {}),
  };

  const matches = pool
    .filter((p) => p.dish_id !== reference.dish_id)
    .filter((p) => (!input.less_spicy ? true : p.vector.spice <= reference.vector.spice))
    .filter((p) => (!input.cheaper ? true : p.price_inr < reference.price_inr))
    .map((p) => {
      const similarity = cosineSimilarityDna(targetVec, p.vector);
      const reasons: string[] = [`${Math.round(similarity * 100)}% taste match`];
      if (input.less_spicy && p.vector.spice < reference.vector.spice) reasons.push("Less spicy");
      if (input.cheaper && p.price_inr < reference.price_inr) {
        reasons.push(`Saves ₹${reference.price_inr - p.price_inr}`);
      }
      return { ...p, similarity, reason: reasons.join(" · ") };
    })
    .sort((a, b) => b.similarity - a.similarity || a.price_inr - b.price_inr)
    .slice(0, Math.max(1, Math.min(8, input.limit ?? 4)));

  return { reference, matches };
}

