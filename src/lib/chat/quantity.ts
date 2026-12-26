import { updateCartItemQuantity, viewCart } from "../commerce/kernel";
import type { CartItemView, UserProfile } from "../types";

export type QuantityOpType = "SET" | "INCREMENT" | "DECREMENT" | "MULTIPLY" | "REMOVE";

export interface ParsedQuantityIntent {
  op: QuantityOpType;
  value: number;
  targetHint: string | null;
}

export interface QuantityExecutionResult {
  handled: boolean;
  ambiguous?: boolean;
  emptyCart?: boolean;
  op?: QuantityOpType;
  previousQty?: number;
  nextQty?: number;
  item?: CartItemView;
  reply: string;
  suggested_actions: string[];
  invalidated_leases?: number;
}

const WORD_TO_NUM: Record<string, number> = {
  zero: 0,
  one: 1,
  ek: 1,
  single: 1,
  two: 2,
  do: 2,
  couple: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  six: 6,
  che: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseQtyNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  if (lower in WORD_TO_NUM) return WORD_TO_NUM[lower];
  return null;
}

function extractTargetHint(text: string): string | null {
  const stopWords = new Set([
    "make", "it", "the", "set", "qty", "quantity", "to", "change", "update",
    "add", "more", "another", "extra", "remove", "drop", "delete", "reduce",
    "less", "decrease", "minus", "double", "triple", "times", "multiply",
    "by", "from", "cart", "my", "please", "kar", "do", "aur", "ek", "hatao",
    "nikalo", "kam", "karo", "for", "of", "item", "dish", "order", "this",
    "that", "plates", "plate", "bowls", "bowl", "pieces", "piece", "one",
    "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "all", "now", "in", "a", "an",
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t) && !/^\d+$/.test(t));
  return tokens.length > 0 ? tokens.join(" ") : null;
}

/**
 * Deterministically parses natural-language cart quantity mutations (EN + Hinglish)
 * so LLM planners can never confuse "make it two" (SET=2) with add_to_cart(qty=2) (+2).
 */
export function parseQuantityIntent(rawText: string): ParsedQuantityIntent | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  if (!text) return null;

  // Never hijack place_order / search / swap prompts
  if (/\b(swap|replace|search|find|show\s+me|track|cancel\s+order|preview|place\s+order|bill)\b/i.test(lower)) {
    return null;
  }

  // 1. MULTIPLY: "double it", "triple it", "multiply by 3", "2x it"
  if (/\bdouble\s+(?:it|that|this|the\s+\w+)?\b/i.test(lower)) {
    return { op: "MULTIPLY", value: 2, targetHint: extractTargetHint(text) };
  }
  if (/\btriple\s+(?:it|that|this|the\s+\w+)?\b/i.test(lower)) {
    return { op: "MULTIPLY", value: 3, targetHint: extractTargetHint(text) };
  }
  const multMatch = lower.match(/\bmultiply(?:\s+[\w\s]+?)?\s+by\s+(\d+|one|two|three|four|five)\b/i);
  if (multMatch) {
    const val = parseQtyNumber(multMatch[1]);
    if (val && val >= 1) return { op: "MULTIPLY", value: val, targetHint: extractTargetHint(text) };
  }

  // 2. DECREMENT: "remove one", "take off 2", "one less", "decrease by 1", "ek kam karo"
  const decMatch =
    lower.match(/\b(?:remove|drop|delete|minus|decrease|reduce|take\s+off)\s+(?:by\s+)?(\d+|one|two|three|four|five|ek|do|teen)\b/i) ??
    lower.match(/\b(\d+|one|two|three|four|five|ek|do|teen)\s+(?:less|fewer|kam)\b/i);
  if (decMatch) {
    const val = parseQtyNumber(decMatch[1]);
    if (val && val >= 1) {
      return { op: "DECREMENT", value: val, targetHint: extractTargetHint(text) };
    }
  }

  // 3. REMOVE: "remove it", "remove paneer", "delete biryani", "ek hatao" -> full remove
  if (/\b(?:remove|delete|drop|take\s+out)\b|\b(?:hatao|nikalo)\b/i.test(lower)) {
    if (/\b(?:hatao|nikalo)\b/i.test(lower) && /\b(?:ek|1|one)\b/i.test(lower)) {
      return { op: "DECREMENT", value: 1, targetHint: extractTargetHint(text) };
    }
    return { op: "REMOVE", value: 0, targetHint: extractTargetHint(text) };
  }

  // 4. INCREMENT: "add two more", "add one more", "1 more", "another one", "ek aur"
  const incMatch =
    lower.match(/\b(?:add|need|want|give\s+me)?\s*(\d+|one|two|three|four|five|ek|do|teen)\s+(?:more|extra|aur)\b/i) ??
    lower.match(/\b(?:another)\s+(\d+|one|two|three|four|five)?\b/i) ??
    lower.match(/\b(?:increase|plus|bump)(?:\s+[\w\s]+?)?\s+by\s+(\d+|one|two|three|four|five)\b/i);
  if (incMatch) {
    const val = parseQtyNumber(incMatch[1]) ?? 1;
    if (val >= 1) return { op: "INCREMENT", value: val, targetHint: extractTargetHint(text) };
  }

  // 5. SET: "make it two", "make that 3", "set quantity to 2", "change paneer to 3", "do kar do"
  const setMatch =
    lower.match(/\b(?:make|change|set|update)(?:\s+(?:it|that|this|the|qty|quantity|count|my|cart|order|[\p{L}\p{N}]+)){0,4}\s+(?:to\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|do|teen|char|chaar|paanch|panch)\b/iu) ??
    lower.match(/\b(one|two|three|four|five|six|do|teen|char|chaar|paanch|panch|\d{1,2})\s+kar\s*do\b/i);
  if (setMatch) {
    const val = parseQtyNumber(setMatch[1]);
    if (val !== null) {
      if (val === 0) return { op: "REMOVE", value: 0, targetHint: extractTargetHint(text) };
      return { op: "SET", value: Math.min(50, Math.max(1, val)), targetHint: extractTargetHint(text) };
    }
  }

  return null;
}

/**
 * Resolves the target cart item safely; returns ambiguous=true when multiple items
 * exist and the user didn't clearly specify which dish to modify.
 */
export function resolveCartItem(
  items: CartItemView[],
  targetHint: string | null
): { item?: CartItemView; ambiguous?: boolean } {
  if (items.length === 0) return {};
  if (items.length === 1) return { item: items[0] };

  if (targetHint) {
    const hintTokens = targetHint.split(/\s+/).filter((t) => t.length >= 3);
    const scored = items
      .map((item) => {
        const hay = item.name.toLowerCase();
        const score = hintTokens.filter((t) => hay.includes(t)).length;
        return { item, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 1 || (scored.length > 1 && scored[0].score > scored[1].score)) {
      return { item: scored[0].item };
    }
  }

  return { ambiguous: true };
}

export function computeNextQuantity(
  currentQty: number,
  op: QuantityOpType,
  value: number
): number {
  switch (op) {
    case "SET":
      return Math.min(50, Math.max(0, Math.floor(value)));
    case "INCREMENT":
      return Math.min(50, currentQty + Math.max(1, Math.floor(value)));
    case "DECREMENT":
      return Math.max(0, currentQty - Math.max(1, Math.floor(value)));
    case "MULTIPLY":
      return Math.min(50, Math.max(1, currentQty * Math.max(1, Math.floor(value))));
    case "REMOVE":
      return 0;
  }
}

export async function executeQuantityIntent(
  user: UserProfile,
  intent: ParsedQuantityIntent
): Promise<QuantityExecutionResult> {
  const cart = await viewCart(user, "chat");
  if (!cart.items.length || !cart.restaurant) {
    return {
      handled: true,
      emptyCart: true,
      op: intent.op,
      reply: "Your cart is empty right now, so there's nothing to update yet. Tell me what dish you'd like to add!",
      suggested_actions: ["Find paneer biryani", "Find vegetarian food under ₹350"],
    };
  }

  const resolved = resolveCartItem(cart.items, intent.targetHint);
  if (resolved.ambiguous || !resolved.item) {
    const names = cart.items.map((i) => `**${i.name}** (${i.quantity}×)`).join(" or ");
    return {
      handled: true,
      ambiguous: true,
      op: intent.op,
      reply: `Which item in your cart should I update — ${names}?`,
      suggested_actions: cart.items.slice(0, 3).map((i) =>
        intent.op === "REMOVE"
          ? `Remove ${i.name}`
          : intent.op === "MULTIPLY"
            ? `Double ${i.name}`
            : intent.op === "INCREMENT"
              ? `Add ${intent.value} more ${i.name}`
              : intent.op === "DECREMENT"
                ? `Remove ${intent.value} ${i.name}`
                : `Make ${i.name} ${intent.value}`
      ),
    };
  }

  const target = resolved.item;
  const previousQty = target.quantity;
  const nextQty = computeNextQuantity(previousQty, intent.op, intent.value);
  const { cart: updated, invalidated_leases } = await updateCartItemQuantity(
    user,
    target.dish_id,
    nextQty
  );

  const leaseNote =
    invalidated_leases > 0
      ? " Previous checkout confirmation was invalidated since your cart changed."
      : "";

  const verbText =
    nextQty === 0
      ? `Removed **${target.name}** (was ${previousQty}×)`
      : `Updated **${target.name}** from **${previousQty}× → ${nextQty}×** (₹${target.unit_price_inr} each)`;

  return {
    handled: true,
    op: intent.op,
    previousQty,
    nextQty,
    item: target,
    invalidated_leases,
    reply: `${verbText} at **${cart.restaurant.name}**.\n\nNew total: **₹${updated.pricing.total_inr}**${updated.item_count === 0 ? " (cart is now empty)." : `.${leaseNote} Say **"Show my bill"** when you're ready to review and confirm.`}`,
    suggested_actions:
      updated.item_count === 0
        ? ["Find paneer biryani", "Find dinner for two under ₹500"]
        : ["Show my bill", "View my cart", "Confirm & place order"],
  };
}
