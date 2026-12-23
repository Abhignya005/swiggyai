import crypto from "node:crypto";
import type {
  AllergenTag,
  DietPreference,
  DishRecord,
  EtaBreakdown,
  GuardrailEvaluation,
  PolicyReason,
  PricingBreakdown,
  RestaurantRecord,
  UserProfile,
  WeatherCondition,
} from "../types";

export const HIGH_VALUE_THRESHOLD_INR = Number(
  process.env.HIGH_VALUE_THRESHOLD_INR || 2000
);

export const CHECKOUT_LEASE_TTL_SECONDS = Number(
  process.env.CHECKOUT_LEASE_TTL_SECONDS || 300
);

export const WEATHER_BUFFER_MINS: Record<WeatherCondition, number> = {
  CLEAR: 0,
  LIGHT_RAIN: 8,
  HEAVY_RAIN: 18,
  STORM: 28,
};

export const WEATHER_SURGE_INR: Record<WeatherCondition, number> = {
  CLEAR: 0,
  LIGHT_RAIN: 0,
  HEAVY_RAIN: 15,
  STORM: 25,
};

const ALLERGEN_KEYWORDS: Record<AllergenTag, string[]> = {
  PEANUTS: ["peanut", "groundnut", "singdana", "moongfali", "satay", "chikki"],
  TREE_NUTS: [
    "cashew",
    "kaju",
    "almond",
    "badam",
    "pistachio",
    "pista",
    "walnut",
    "hazelnut",
    "pecan",
    "tree nut",
  ],
  DAIRY: [
    "paneer",
    "cheese",
    "butter",
    "ghee",
    "cream",
    "malai",
    "curd",
    "yogurt",
    "raita",
    "lassi",
    "milk",
    "khoya",
    "mawa",
    "kulfi",
    "dairy",
    "buttermilk",
  ],
  GLUTEN: [
    "wheat",
    "maida",
    "naan",
    "roti",
    "paratha",
    "kulcha",
    "bhatura",
    "bread",
    "pasta",
    "noodle",
    "burger",
    "pizza",
    "puff",
    "samosa",
    "gluten",
    "sev",
    "puri",
  ],
  SHELLFISH: ["prawn", "shrimp", "crab", "lobster", "shellfish", "clam", "mussel"],
  SOY: ["soy", "soya", "tofu", "edamame", "teriyaki", "miso"],
  EGG: ["egg", "anda", "omelette", "mayonnaise", "mayo", "meringue"],
  SESAME: ["sesame", "til", "tahini", "hummus"],
};

const ALLERGEN_ALIASES: Record<string, AllergenTag> = {
  peanut: "PEANUTS",
  peanuts: "PEANUTS",
  groundnut: "PEANUTS",
  groundnuts: "PEANUTS",
  moongfali: "PEANUTS",
  singdana: "PEANUTS",
  nut: "TREE_NUTS",
  nuts: "TREE_NUTS",
  "tree nut": "TREE_NUTS",
  "tree nuts": "TREE_NUTS",
  tree_nut: "TREE_NUTS",
  tree_nuts: "TREE_NUTS",
  cashew: "TREE_NUTS",
  cashews: "TREE_NUTS",
  kaju: "TREE_NUTS",
  almond: "TREE_NUTS",
  almonds: "TREE_NUTS",
  badam: "TREE_NUTS",
  pistachio: "TREE_NUTS",
  pista: "TREE_NUTS",
  walnut: "TREE_NUTS",
  hazelnut: "TREE_NUTS",
  dairy: "DAIRY",
  milk: "DAIRY",
  lactose: "DAIRY",
  cheese: "DAIRY",
  paneer: "DAIRY",
  butter: "DAIRY",
  ghee: "DAIRY",
  gluten: "GLUTEN",
  wheat: "GLUTEN",
  maida: "GLUTEN",
  shellfish: "SHELLFISH",
  prawn: "SHELLFISH",
  prawns: "SHELLFISH",
  shrimp: "SHELLFISH",
  crab: "SHELLFISH",
  lobster: "SHELLFISH",
  soy: "SOY",
  soya: "SOY",
  tofu: "SOY",
  egg: "EGG",
  eggs: "EGG",
  anda: "EGG",
  sesame: "SESAME",
  til: "SESAME",
  tahini: "SESAME",
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeAllergenInput(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, "")
    .replace(/\s+/g, " ")
    .slice(0, 40)
    .trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  if (ALLERGEN_ALIASES[lower]) return ALLERGEN_ALIASES[lower];

  const normalized = lower.replace(/[\s-]+/g, "_").toUpperCase();
  if (normalized in ALLERGEN_KEYWORDS) return normalized;
  return normalized;
}

export function normalizeAllergenList(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const norm = normalizeAllergenInput(item);
    if (norm) seen.add(norm);
    if (seen.size >= 20) break;
  }
  return Array.from(seen);
}

const NON_JAIN_KEYWORDS = [
  "onion",
  "pyaaz",
  "garlic",
  "lahsun",
  "lehsun",
  "potato",
  "aloo",
  "carrot",
  "gajar",
  "radish",
  "mooli",
  "beetroot",
  "ginger",
  "adrak",
];

/**
 * Deterministic diet & allergen firewall.
 * Evaluates a dish against a user's profile strictly in code—never trusts
 * LLM reasoning or untrusted merchant description text.
 */
export function evaluateDishGuardrails(
  user: Pick<UserProfile, "diet_preference" | "allergens">,
  dish: Pick<
    DishRecord,
    | "name"
    | "diet_tag"
    | "is_jain_compatible"
    | "contains_onion_garlic"
    | "contains_root_veg"
    | "allergens"
    | "tags"
    | "sanitized_description"
    | "is_available"
  >
): GuardrailEvaluation {
  const reasons: PolicyReason[] = [];

  if (!dish.is_available) {
    reasons.push({
      code: "DISH_UNAVAILABLE",
      severity: "BLOCK",
      message: `${dish.name} is currently unavailable at this restaurant.`,
    });
  }

  const diet: DietPreference = user.diet_preference || "ANY";
  const textCorpus = `${dish.name} ${dish.sanitized_description} ${dish.tags.join(" ")}`.toLowerCase();

  // 1. Diet & Jain rules (enforced deterministically in code)
  if (diet === "VEG" || diet === "PURE_VEG") {
    if (dish.diet_tag === "NON_VEG") {
      reasons.push({
        code: "DIET_VIOLATION_NON_VEG",
        severity: "BLOCK",
        message: `Blocked by ${diet} policy: dish is tagged NON_VEG.`,
      });
    } else if (dish.diet_tag === "EGG") {
      reasons.push({
        code: "DIET_VIOLATION_EGG",
        severity: "BLOCK",
        message: `Blocked by ${diet} policy: dish contains egg (EGG).`,
      });
    }
  } else if (diet === "EGGETARIAN") {
    if (dish.diet_tag === "NON_VEG") {
      reasons.push({
        code: "DIET_VIOLATION_NON_VEG",
        severity: "BLOCK",
        message: "Blocked by EGGETARIAN policy: dish is tagged NON_VEG.",
      });
    }
  } else if (diet === "VEGAN") {
    if (dish.diet_tag === "NON_VEG" || dish.diet_tag === "EGG") {
      reasons.push({
        code: "DIET_VIOLATION_ANIMAL_PRODUCT",
        severity: "BLOCK",
        message: `Blocked by VEGAN policy: dish is tagged ${dish.diet_tag}.`,
      });
    }
    if (dish.allergens.includes("DAIRY") || dish.allergens.includes("EGG")) {
      reasons.push({
        code: "VEGAN_DAIRY_OR_EGG_VIOLATION",
        severity: "BLOCK",
        message: "Blocked by VEGAN policy: contains dairy or egg allergens.",
      });
    }
    if (/\bhoney\b(?!\s*[-\s]?free\b)/i.test(textCorpus)) {
      reasons.push({
        code: "VEGAN_HONEY_VIOLATION",
        severity: "BLOCK",
        message: "Blocked by VEGAN policy: contains honey.",
      });
    }
  } else if (diet === "JAIN") {
    if (dish.diet_tag === "NON_VEG" || dish.diet_tag === "EGG") {
      reasons.push({
        code: "JAIN_ANIMAL_PRODUCT_VIOLATION",
        severity: "BLOCK",
        message: `Blocked by JAIN policy: dish is tagged ${dish.diet_tag}.`,
      });
    }
    if (dish.contains_onion_garlic) {
      reasons.push({
        code: "JAIN_ONION_GARLIC_VIOLATION",
        severity: "BLOCK",
        message: "Blocked by JAIN policy: contains onion or garlic.",
      });
    }
    if (dish.contains_root_veg) {
      reasons.push({
        code: "JAIN_ROOT_VEG_VIOLATION",
        severity: "BLOCK",
        message: "Blocked by JAIN policy: contains root vegetables.",
      });
    }
    if (!dish.is_jain_compatible) {
      const matchedKeyword = NON_JAIN_KEYWORDS.find((kw) =>
        new RegExp(`\\b${kw}\\b`, "i").test(textCorpus)
      );
      reasons.push({
        code: "JAIN_INCOMPATIBLE",
        severity: "BLOCK",
        message: matchedKeyword
          ? `Blocked by JAIN policy: non-Jain ingredient detected (${matchedKeyword}).`
          : "Blocked by JAIN policy: dish is not certified Jain-compatible.",
      });
    }
  }

  // 2. Allergen hard-block firewall (tag check + negation-aware keyword defense-in-depth)
  // Strip negated claims (e.g. "peanut-free", "no dairy") ONLY for keyword scanning;
  // explicit structured allergen tags ALWAYS hard-block regardless of description text.
  const positiveTextCorpus = textCorpus
    .replace(/\b(?:no|without|zero|free\s+of)[-\s]+[a-z]+\b/gi, " ")
    .replace(/\b[a-z]+[-\s]?free\b/gi, " ");

  const userAllergens = Array.from(new Set(user.allergens || []));
  for (const allergen of userAllergens) {
    const tagMatch = (dish.allergens as string[]).includes(allergen);
    const canonicalKeywords = ALLERGEN_KEYWORDS[allergen as AllergenTag];
    const keywords = canonicalKeywords ?? [allergen.toLowerCase().replace(/_/g, " ")];
    const keywordMatch = !tagMatch
      ? keywords.find((kw) =>
          new RegExp(`\\b${escapeRegExp(kw)}s?\\b`, "i").test(positiveTextCorpus)
        )
      : undefined;

    if (tagMatch || keywordMatch) {
      reasons.push({
        code: `ALLERGEN_BLOCK_${allergen}`,
        severity: "BLOCK",
        message: tagMatch
          ? `Hard-blocked by allergen firewall: contains ${allergen}.`
          : `Hard-blocked by allergen firewall: ingredient keyword '${keywordMatch}' implies ${allergen}.`,
      });
    }
  }

  return {
    status: reasons.some((r) => r.severity === "BLOCK") ? "BLOCKED" : "ALLOWED",
    reasons,
  };
}

export function evaluateRestaurantOpenGuard(
  restaurant: Pick<RestaurantRecord, "name" | "is_open">
): GuardrailEvaluation {
  if (!restaurant.is_open) {
    return {
      status: "BLOCKED",
      reasons: [
        {
          code: "RESTAURANT_CLOSED",
          severity: "BLOCK",
          message: `${restaurant.name} is currently closed and cannot accept orders.`,
        },
      ],
    };
  }
  return { status: "ALLOWED", reasons: [] };
}

export function calculateEtaBreakdown(
  avgPrepMins: number,
  distanceKm: number,
  weatherCondition: WeatherCondition = "CLEAR"
): EtaBreakdown {
  const prep_mins = Math.max(8, Math.round(avgPrepMins));
  const travel_mins = Math.max(4, Math.ceil(distanceKm * 3.8));
  const weather_buffer_mins = WEATHER_BUFFER_MINS[weatherCondition] ?? 0;
  return {
    prep_mins,
    travel_mins,
    weather_buffer_mins,
    weather_condition: weatherCondition,
    total_eta_mins: prep_mins + travel_mins + weather_buffer_mins,
  };
}

export function calculatePricing(
  items: Array<{ quantity: number; unit_price_inr: number }>,
  weatherCondition: WeatherCondition = "CLEAR"
): PricingBreakdown {
  const subtotal_inr = items.reduce(
    (sum, item) => sum + item.quantity * item.unit_price_inr,
    0
  );
  if (subtotal_inr === 0) {
    return {
      subtotal_inr: 0,
      delivery_fee_inr: 0,
      taxes_inr: 0,
      total_inr: 0,
      requires_high_value_confirm: false,
      high_value_threshold_inr: HIGH_VALUE_THRESHOLD_INR,
    };
  }
  const baseDelivery = subtotal_inr >= 499 ? 0 : 39;
  const surge = WEATHER_SURGE_INR[weatherCondition] ?? 0;
  const delivery_fee_inr = baseDelivery + surge;
  const taxes_inr = Math.round(subtotal_inr * 0.05);
  const total_inr = subtotal_inr + delivery_fee_inr + taxes_inr;

  return {
    subtotal_inr,
    delivery_fee_inr,
    taxes_inr,
    total_inr,
    requires_high_value_confirm: total_inr > HIGH_VALUE_THRESHOLD_INR,
    high_value_threshold_inr: HIGH_VALUE_THRESHOLD_INR,
  };
}

/**
 * Deterministic SHA-256 hash over canonical cart contents.
 * Any quantity, dish, restaurant, or total change alters the digest and
 * invalidates stale checkout leases.
 */
export function computeCartHash(input: {
  user_id: string;
  restaurant_id: string;
  items: Array<{ dish_id: string; quantity: number; unit_price_inr: number }>;
  total_inr: number;
}): string {
  const sortedItems = [...input.items]
    .map((item) => ({
      dish_id: item.dish_id,
      quantity: item.quantity,
      unit_price_inr: item.unit_price_inr,
    }))
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id));

  const canonical = JSON.stringify({
    user_id: input.user_id,
    restaurant_id: input.restaurant_id,
    items: sortedItems,
    total_inr: input.total_inr,
  });

  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function hashBearerToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateBearerToken(): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const secret = crypto.randomBytes(24).toString("base64url");
  const rawToken = `tg_live_${secret}`;
  return {
    rawToken,
    tokenHash: hashBearerToken(rawToken),
    tokenPrefix: rawToken.slice(0, 14),
  };
}

