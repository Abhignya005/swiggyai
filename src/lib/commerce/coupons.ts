import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction, type DbClient } from "../db";
import type { UserProfile } from "../types";

export type BrainGameType = "scramble" | "math" | "trivia" | "memory";
export type CouponDiscountType = "FLAT" | "PERCENT" | "FREE_DELIVERY";

export const MAX_ACTIVE_COUPONS_PER_USER = 3;
export const MAX_GLOBAL_DISCOUNT_INR = 75;
export const MAX_DISCOUNT_RATIO = 0.2; // Never exceed 20% of food subtotal
export const MAX_CHALLENGE_ATTEMPTS = 3;
export const COUPON_TTL_DAYS = 7;

export interface CouponRecord {
  code: string;
  user_id: string;
  title: string;
  description: string;
  discount_type: CouponDiscountType;
  discount_value: number;
  max_discount_inr: number;
  min_order_inr: number;
  source_game: BrainGameType;
  expires_at: string;
  used_at: string | null;
  order_id: string | null;
  created_at: string;
}

export interface BrainGameChallengeView {
  challenge_id: string;
  game_type: BrainGameType;
  title: string;
  prompt: string;
  hint: string;
  reward_preview: string;
  options?: string[];
  scrambled_word?: string;
  memory_pairs?: Array<{ id: string; emoji: string; label: string }>;
  attempts_left: number;
  expires_at: string;
}

interface RewardSpec {
  prefix: string;
  title: string;
  description: string;
  discount_type: CouponDiscountType;
  discount_value: number;
  max_discount_inr: number;
  min_order_inr: number;
}

const REWARD_SPECS: Record<BrainGameType, RewardSpec> = {
  scramble: {
    prefix: "TG25",
    title: "₹25 Off Food Order",
    description: "Save ₹25 on orders with subtotal of ₹199 or more.",
    discount_type: "FLAT",
    discount_value: 25,
    max_discount_inr: 25,
    min_order_inr: 199,
  },
  math: {
    prefix: "TG40",
    title: "₹40 Off Food Order",
    description: "Save ₹40 on orders with subtotal of ₹299 or more.",
    discount_type: "FLAT",
    discount_value: 40,
    max_discount_inr: 40,
    min_order_inr: 299,
  },
  trivia: {
    prefix: "TGFREE",
    title: "Free Delivery",
    description: "Waives base ₹39 delivery fee on orders of ₹249 or more.",
    discount_type: "FREE_DELIVERY",
    discount_value: 39,
    max_discount_inr: 39,
    min_order_inr: 249,
  },
  memory: {
    prefix: "TG10",
    title: "10% Off (up to ₹75)",
    description: "Save 10% up to ₹75 on orders with subtotal of ₹349 or more.",
    discount_type: "PERCENT",
    discount_value: 10,
    max_discount_inr: 75,
    min_order_inr: 349,
  },
};

const SCRAMBLE_WORDS: Array<{ word: string; hint: string }> = [
  { word: "BIRYANI", hint: "Fragrant layered saffron rice dish popular in Hyderabad & Bengaluru" },
  { word: "PANEER", hint: "Soft Indian cottage cheese loved in tikka and butter masala" },
  { word: "SAFFRON", hint: "Precious golden spice strands used in royal biryani & kheer" },
  { word: "CARDAMOM", hint: "Aromatic green pod spice called elaichi in Hindi" },
  { word: "TANDOOR", hint: "Clay oven used to bake crisp garlic naan and smoky kebabs" },
  { word: "MASALA", hint: "Signature blend of roasted Indian spices" },
  { word: "SAMOSA", hint: "Crispy golden triangular snack stuffed with spiced potatoes" },
  { word: "CHUTNEY", hint: "Zesty coconut or mint dip served beside dosa & idli" },
];

const TRIVIA_BANK: Array<{ q: string; options: string[]; answer: string; hint: string }> = [
  {
    q: "Which city is famously known for its slow-cooked Kachchi Dum Biryani?",
    options: ["Hyderabad", "Jaipur", "Kochi", "Indore"],
    answer: "Hyderabad",
    hint: "Also known as the City of Pearls.",
  },
  {
    q: "In traditional Jain cuisine, which pair of ingredients is strictly avoided?",
    options: ["Onion & garlic", "Rice & lentils", "Paneer & coriander", "Cumin & turmeric"],
    answer: "Onion & garlic",
    hint: "Root vegetables grown underground are also skipped.",
  },
  {
    q: "Which fermented crepe is a breakfast staple of South India?",
    options: ["Masala Dosa", "Kulcha", "Thepla", "Litti"],
    answer: "Masala Dosa",
    hint: "Crispy golden rice-and-lentil pancake.",
  },
  {
    q: "Which spice gives butter chicken and tikka masala their warm golden colour and earthy aroma?",
    options: ["Turmeric", "Fennel", "Vanilla", "Mint"],
    answer: "Turmeric",
    hint: "Known as haldi in Indian kitchens.",
  },
  {
    q: "What is 'Ghee'?",
    options: ["Clarified butter", "Roasted chickpea flour", "Spiced yogurt drink", "Coconut milk"],
    answer: "Clarified butter",
    hint: "Used generously on hot rotis and dal tadka.",
  },
  {
    q: "Which popular steamed dumpling dish arrived in India from Tibet & Nepal?",
    options: ["Momos", "Dhokla", "Paniyaram", "Modak"],
    answer: "Momos",
    hint: "Served with fiery red chili-garlic chutney.",
  },
];

const MEMORY_ICON_SETS: Array<Array<{ id: string; emoji: string; label: string }>> = [
  [
    { id: "biryani", emoji: "🍛", label: "Biryani" },
    { id: "dosa", emoji: "🥞", label: "Dosa" },
    { id: "pizza", emoji: "🍕", label: "Pizza" },
    { id: "chai", emoji: "☕", label: "Chai" },
  ],
  [
    { id: "noodles", emoji: "🍜", label: "Noodles" },
    { id: "burger", emoji: "🍔", label: "Burger" },
    { id: "salad", emoji: "🥗", label: "Salad" },
    { id: "dessert", emoji: "🍮", label: "Gulab" },
  ],
];

function hashAnswer(challengeId: string, answer: string): string {
  return crypto
    .createHash("sha256")
    .update(`twiggy-game:${challengeId}:${answer.trim().toLowerCase()}`)
    .digest("hex");
}

function scrambleString(word: string): string {
  const chars = word.split("");
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const candidate = chars.join("");
    if (candidate !== word) return candidate;
  }
  return word.split("").reverse().join("");
}

function mapCouponRow(row: Record<string, unknown>): CouponRecord {
  return {
    code: String(row.code),
    user_id: String(row.user_id),
    title: String(row.title),
    description: String(row.description),
    discount_type: String(row.discount_type) as CouponDiscountType,
    discount_value: Number(row.discount_value),
    max_discount_inr: Number(row.max_discount_inr),
    min_order_inr: Number(row.min_order_inr),
    source_game: String(row.source_game) as BrainGameType,
    expires_at: String(row.expires_at),
    used_at: row.used_at ? String(row.used_at) : null,
    order_id: row.order_id ? String(row.order_id) : null,
    created_at: String(row.created_at),
  };
}

/**
 * Computes a server-verified, strictly reasonable coupon discount.
 * Caps every coupon at both min(max_discount_inr, ₹75) and 20% of food subtotal.
 */
export function evaluateCouponDiscount(
  coupon: CouponRecord | null | undefined,
  subtotalInr: number,
  baseDeliveryFeeInr: number
): { valid: boolean; discount_inr: number; reason?: string } {
  if (!coupon) return { valid: false, discount_inr: 0, reason: "NO_COUPON" };
  if (coupon.used_at) return { valid: false, discount_inr: 0, reason: "COUPON_ALREADY_USED" };
  if (new Date(coupon.expires_at).getTime() <= Date.now()) {
    return { valid: false, discount_inr: 0, reason: "COUPON_EXPIRED" };
  }
  if (subtotalInr < coupon.min_order_inr) {
    return {
      valid: false,
      discount_inr: 0,
      reason: `Add ₹${coupon.min_order_inr - subtotalInr} more to use ${coupon.code} (min ₹${coupon.min_order_inr}).`,
    };
  }

  let rawDiscount = 0;
  if (coupon.discount_type === "FLAT") {
    rawDiscount = coupon.discount_value;
  } else if (coupon.discount_type === "PERCENT") {
    rawDiscount = Math.round((subtotalInr * coupon.discount_value) / 100);
  } else if (coupon.discount_type === "FREE_DELIVERY") {
    rawDiscount = Math.min(baseDeliveryFeeInr, coupon.max_discount_inr);
  }

  const ratioCap = coupon.discount_type === "FREE_DELIVERY"
    ? baseDeliveryFeeInr
    : Math.floor(subtotalInr * MAX_DISCOUNT_RATIO);
  const hardCap = Math.min(coupon.max_discount_inr, MAX_GLOBAL_DISCOUNT_INR, ratioCap);
  const finalDiscount = Math.max(0, Math.min(rawDiscount, hardCap));

  if (finalDiscount === 0 && coupon.discount_type === "FREE_DELIVERY") {
    return {
      valid: false,
      discount_inr: 0,
      reason: "Delivery is already FREE on orders ₹499+! Save this coupon for a smaller order.",
    };
  }

  return { valid: finalDiscount > 0, discount_inr: finalDiscount };
}

export async function listCouponsForUser(userId: string): Promise<{
  active: CouponRecord[];
  used_or_expired: CouponRecord[];
  max_active: number;
}> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<Record<string, unknown>>(
    `SELECT * FROM coupons WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`,
    [userId]
  );
  const now = Date.now();
  const active: CouponRecord[] = [];
  const used_or_expired: CouponRecord[] = [];
  for (const r of rows) {
    const c = mapCouponRow(r);
    if (!c.used_at && new Date(c.expires_at).getTime() > now) active.push(c);
    else used_or_expired.push(c);
  }
  return { active, used_or_expired, max_active: MAX_ACTIVE_COUPONS_PER_USER };
}

export async function getCouponForUser(
  tx: DbClient,
  userId: string,
  code: string
): Promise<CouponRecord | null> {
  const row = await tx.get<Record<string, unknown>>(
    `SELECT * FROM coupons WHERE code = ? AND user_id = ?`,
    [code.trim().toUpperCase(), userId]
  );
  return row ? mapCouponRow(row) : null;
}

export async function createBrainGameChallenge(
  user: UserProfile,
  gameType: BrainGameType
): Promise<BrainGameChallengeView> {
  const db = await ensureDatabaseReady();
  const challengeId = `game_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
  const reward = REWARD_SPECS[gameType];

  let title = "";
  let prompt = "";
  let hint = "";
  let answer = "";
  let options: string[] | undefined;
  let scrambled_word: string | undefined;
  let memory_pairs: Array<{ id: string; emoji: string; label: string }> | undefined;

  if (gameType === "scramble") {
    const pick = SCRAMBLE_WORDS[crypto.randomInt(0, SCRAMBLE_WORDS.length)];
    scrambled_word = scrambleString(pick.word);
    title = "Spice & Dish Unscramble";
    prompt = "Unscramble the letters to name this classic Indian food word:";
    hint = pick.hint;
    answer = pick.word;
  } else if (gameType === "math") {
    const qty = crypto.randomInt(2, 4);
    const unit = [110, 125, 135, 145, 160, 180][crypto.randomInt(0, 6)];
    const side = [30, 40, 50, 60][crypto.randomInt(0, 4)];
    const off = [20, 25, 30, 50][crypto.randomInt(0, 4)];
    const total = qty * unit + side - off;
    title = "Quick Bill Brain Teaser";
    prompt = `Calculate the exact bill: ${qty} × ₹${unit} + ₹${side} − ₹${off}`;
    hint = "Multiply first, then add the side dish and subtract the instant discount.";
    answer = String(total);
  } else if (gameType === "trivia") {
    const pick = TRIVIA_BANK[crypto.randomInt(0, TRIVIA_BANK.length)];
    title = "Foodie Trivia Challenge";
    prompt = pick.q;
    hint = pick.hint;
    options = [...pick.options].sort(() => crypto.randomInt(-1, 2));
    answer = pick.answer;
  } else {
    const set = MEMORY_ICON_SETS[crypto.randomInt(0, MEMORY_ICON_SETS.length)];
    memory_pairs = set;
    title = "Dish Memory Pair Match";
    prompt = "Match all 4 food pairs in 10 moves or fewer to unlock your offer!";
    hint = "Flip two tiles at a time and remember where each dish sits.";
    answer = `MEMORY_CLEARED:${set.map((s) => s.id).sort().join(",")}`;
  }

  const publicPayload = { title, prompt, hint, options, scrambled_word, memory_pairs };
  await db.run(
    `INSERT INTO brain_game_challenges (
      id, user_id, game_type, payload_json, answer_hash, reward_kind, attempts, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      challengeId,
      user.id,
      gameType,
      JSON.stringify(publicPayload),
      hashAnswer(challengeId, answer),
      reward.prefix,
      expiresAt,
      now.toISOString(),
    ]
  );

  return {
    challenge_id: challengeId,
    game_type: gameType,
    title,
    prompt,
    hint,
    reward_preview: reward.title,
    options,
    scrambled_word,
    memory_pairs,
    attempts_left: MAX_CHALLENGE_ATTEMPTS,
    expires_at: expiresAt,
  };
}

export async function solveBrainGameChallenge(
  user: UserProfile,
  input: { challenge_id: string; answer: string; moves?: number }
): Promise<{
  correct: boolean;
  attempts_left: number;
  message: string;
  coupon?: CouponRecord;
  cap_reached?: boolean;
}> {
  await ensureDatabaseReady();

  return withTransaction(async (tx) => {
    const row = await tx.get<Record<string, unknown>>(
      `SELECT * FROM brain_game_challenges WHERE id = ? AND user_id = ?`,
      [input.challenge_id, user.id]
    );
    if (!row) {
      return { correct: false, attempts_left: 0, message: "Challenge not found. Start a new game!" };
    }
    if (row.solved_at) {
      return { correct: false, attempts_left: 0, message: "This challenge was already solved." };
    }
    if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
      return { correct: false, attempts_left: 0, message: "Challenge expired. Start a fresh round!" };
    }

    const attempts = Number(row.attempts ?? 0);
    if (attempts >= MAX_CHALLENGE_ATTEMPTS) {
      return { correct: false, attempts_left: 0, message: "No attempts left. Try a new puzzle!" };
    }

    const gameType = String(row.game_type) as BrainGameType;
    const payload = JSON.parse(String(row.payload_json || "{}")) as {
      memory_pairs?: Array<{ id: string }>;
    };

    let candidateAnswer = input.answer.trim();
    if (gameType === "memory") {
      const moves = Number(input.moves ?? 99);
      if (!Number.isFinite(moves) || moves < 4 || moves > 10) {
        await tx.run(
          `UPDATE brain_game_challenges SET attempts = ? WHERE id = ?`,
          [attempts + 1, input.challenge_id]
        );
        return {
          correct: false,
          attempts_left: Math.max(0, MAX_CHALLENGE_ATTEMPTS - (attempts + 1)),
          message: "Finish matching all 4 pairs in 10 moves or fewer to win the coupon!",
        };
      }
      candidateAnswer = `MEMORY_CLEARED:${(payload.memory_pairs || []).map((p) => p.id).sort().join(",")}`;
    }

    const expectedHash = String(row.answer_hash);
    const providedHash = hashAnswer(input.challenge_id, candidateAnswer);
    const match =
      expectedHash.length === providedHash.length &&
      crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(providedHash));

    if (!match) {
      const nextAttempts = attempts + 1;
      await tx.run(`UPDATE brain_game_challenges SET attempts = ? WHERE id = ?`, [
        nextAttempts,
        input.challenge_id,
      ]);
      const left = Math.max(0, MAX_CHALLENGE_ATTEMPTS - nextAttempts);
      return {
        correct: false,
        attempts_left: left,
        message: left > 0 ? `Not quite! ${left} ${left === 1 ? "try" : "tries"} left.` : "Out of tries — hit New Puzzle to try again!",
      };
    }

    // Check active coupon wallet cap before minting
    const nowIso = new Date().toISOString();
    const activeRow = await tx.get<{ cnt: number | string }>(
      `SELECT COUNT(*) AS cnt FROM coupons WHERE user_id = ? AND used_at IS NULL AND expires_at > ?`,
      [user.id, nowIso]
    );
    await tx.run(`UPDATE brain_game_challenges SET solved_at = ?, attempts = ? WHERE id = ?`, [
      nowIso,
      attempts + 1,
      input.challenge_id,
    ]);

    if (Number(activeRow?.cnt ?? 0) >= MAX_ACTIVE_COUPONS_PER_USER) {
      return {
        correct: true,
        attempts_left: 0,
        cap_reached: true,
        message: `Nice crack! You already have ${MAX_ACTIVE_COUPONS_PER_USER} active coupons in your wallet — use one at checkout to earn more.`,
      };
    }

    const reward = REWARD_SPECS[gameType];
    const code = `${reward.prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const expiresAt = new Date(Date.now() + COUPON_TTL_DAYS * 24 * 3600 * 1000).toISOString();

    await tx.run(
      `INSERT INTO coupons (
        code, user_id, title, description, discount_type, discount_value,
        max_discount_inr, min_order_inr, source_game, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        user.id,
        reward.title,
        reward.description,
        reward.discount_type,
        reward.discount_value,
        reward.max_discount_inr,
        reward.min_order_inr,
        gameType,
        expiresAt,
        nowIso,
      ]
    );

    const coupon: CouponRecord = {
      code,
      user_id: user.id,
      title: reward.title,
      description: reward.description,
      discount_type: reward.discount_type,
      discount_value: reward.discount_value,
      max_discount_inr: reward.max_discount_inr,
      min_order_inr: reward.min_order_inr,
      source_game: gameType,
      expires_at: expiresAt,
      used_at: null,
      order_id: null,
      created_at: nowIso,
    };

    return {
      correct: true,
      attempts_left: 0,
      message: `Unlocked ${reward.title}! Code ${code} added to your wallet.`,
      coupon,
    };
  });
}
