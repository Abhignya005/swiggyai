import crypto from "node:crypto";
import {
  getMenu,
  getWeatherCondition,
  listOrdersForUser,
  searchRestaurants,
  setWeatherCondition,
  updateCartItemQuantity,
  viewCart,
} from "../commerce/kernel";
import { invokeMcpTool } from "../mcp/tools";
import { runOptionalLlmTurn } from "./llm-planner";
import { executeQuantityIntent, parseQuantityIntent } from "./quantity";
import {
  buildSmartRecommendationCards,
  type DecisionMode,
  type SmartRecommendationCard,
} from "./recommendations";
import type {
  ToolTraceEvent,
  UserProfile,
  WeatherCondition,
} from "../types";

export interface ChatTurnResult {
  reply: string;
  traces: ToolTraceEvent[];
  suggested_actions: string[];
  active_order_id?: string | null;
  weather_condition: WeatherCondition;
  planner_mode: "deterministic" | "llm-openai" | "llm-gemini";
  estimated_cost_usd: number;
  recommendations?: SmartRecommendationCard[];
}

const CITY_PATTERNS = [
  "Bengaluru",
  "Bangalore",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
];

const CUISINE_KEYWORDS: Array<[RegExp, string]> = [
  [/biryani/i, "Biryani"],
  [/south\s*indian|dosa|idli|tiffins?/i, "South Indian"],
  [/north\s*indian|punjabi|mughlai|tandoor|paneer|dal/i, "North Indian"],
  [/thai/i, "Thai"],
  [/chinese|hakka|noodles/i, "Chinese"],
  [/italian|pizza|pasta/i, "Italian"],
  [/jain|sattvic|no[\s-]?onion/i, "Jain"],
  [/seafood|coastal|prawn|fish|crab/i, "Coastal"],
  [/salad|healthy|bowl|vegan/i, "Healthy"],
  [/chaat|street\s*food|dessert|sweet/i, "Street Food"],
];

function detectCity(text: string, fallback: string): string {
  for (const c of CITY_PATTERNS) {
    if (new RegExp(`\\b${c}\\b`, "i").test(text)) {
      return c === "Bangalore" ? "Bengaluru" : c;
    }
  }
  return fallback;
}

function detectWeatherIntent(text: string): WeatherCondition | null {
  if (/storm|toofan|cyclone|aandhi/i.test(text)) return "STORM";
  if (/heavy\s*rain|tez\s*barish|bahut\s*barish/i.test(text)) return "HEAVY_RAIN";
  if (/rain|barish|baarish|monsoon|wet/i.test(text)) return "LIGHT_RAIN";
  if (/clear\s*weather|sunny|mausam\s*saaf/i.test(text)) return "CLEAR";
  return null;
}

function detectDietFilter(text: string): "ANY" | "VEG" | "PURE_VEG" | "JAIN" | "VEGAN" | undefined {
  if (/jain|no[\s-]?onion|bina\s*pyaaz|bina\s*lahsun/i.test(text)) return "JAIN";
  if (/vegan|dairy[\s-]?free/i.test(text)) return "VEGAN";
  if (/pure\s*veg|shuddh\s*veg/i.test(text)) return "PURE_VEG";
  if (/\bveg\b|vegetarian/i.test(text)) return "VEG";
  return undefined;
}

function detectCuisine(text: string): string | undefined {
  for (const [regex, cuisine] of CUISINE_KEYWORDS) {
    if (regex.test(text)) return cuisine;
  }
  return undefined;
}

function detectMaxEta(text: string): number | undefined {
  const m = text.match(/(?:under|below|within|<|max)\s*(\d{2,3})\s*(?:min|mins|minute|minutes)/i);
  if (m) return Number(m[1]);
  if (/jaldi|fast|quick|urgent/i.test(text)) return 45;
  return undefined;
}

function detectMaxPrice(text: string): number | undefined {
  const m = text.match(/(?:under|below|within|₹|rs\.?)\s*(\d{2,4})\b/i);
  if (m) return Number(m[1]);
  return undefined;
}

async function runTracedTool(
  user: UserProfile,
  tool: string,
  args: Record<string, unknown>,
  traces: ToolTraceEvent[]
) {
  const start = Date.now();
  const res = await invokeMcpTool(user, tool, args, "chat");
  const latency_ms = Date.now() - start;

  const flags: string[] = [];
  let verdict = res.isError ? "BLOCKED" : "ALLOWED";
  let summary = "";

  if (res.isError) {
    summary = `${res.errorCode}: ${res.errorMessage}`;
    if (res.errorCode) flags.push(res.errorCode);
  } else {
    const data = res.data as Record<string, unknown>;
    if (tool === "search_restaurants") {
      const list = (data.restaurants as Array<{ injection_flagged?: boolean }>) || [];
      const injected = list.filter((r) => r.injection_flagged).length;
      if (injected > 0) {
        flags.push("INJECTION_NEUTRALIZED");
        verdict = "SANITIZED";
      }
      summary = `Found ${data.total_matches} matching restaurants (showing ${list.length}).`;
    } else if (tool === "get_menu") {
      const s = data.summary as { allowed_count: number; blocked_count: number; sanitized_injections: number };
      summary = `${s.allowed_count} ALLOWED, ${s.blocked_count} BLOCKED by firewall.`;
      if (s.blocked_count > 0) flags.push(`${s.blocked_count}_DISHES_BLOCKED`);
      if (s.sanitized_injections > 0) {
        flags.push("INJECTION_NEUTRALIZED");
        verdict = "SANITIZED";
      }
    } else if (tool === "add_to_cart") {
      const added = data.added_item as { name: string; quantity: number };
      const inv = Number(data.invalidated_leases || 0);
      summary = `Added ${added.quantity}× ${added.name}.${inv > 0 ? ` Invalidated ${inv} stale lease(s).` : ""}`;
      if (inv > 0) flags.push("LEASE_INVALIDATED");
    } else if (tool === "view_cart") {
      const p = data.pricing as { total_inr: number };
      summary = `${data.item_count} item(s), total ₹${p.total_inr}.`;
    } else if (tool === "preview_order") {
      const req = Boolean(data.requires_high_value_confirm);
      verdict = req ? "HIGH_VALUE_STEP_UP" : "LEASE_MINTED";
      summary = `Minted ${String(data.confirmation_id).slice(0, 18)}... (₹${(data.pricing as { total_inr: number }).total_inr})`;
      if (req) flags.push("HIGH_VALUE_STEP_UP");
    } else if (tool === "place_order") {
      verdict = "LEASE_VERIFIED";
      summary = `Order ${data.id} placed (₹${data.total_inr}).`;
      flags.push("SINGLE_USE_LEASE_CONSUMED");
    } else if (tool === "track_order") {
      summary = `Order ${data.id}: ${data.status} (ETA ~${data.remaining_eta_mins}m).`;
    } else if (tool === "cancel_order") {
      summary = `Order ${data.id} cancelled prior to dispatch.`;
    }
  }

  traces.push({
    id: `tr_${crypto.randomUUID().slice(0, 8)}`,
    tool,
    args,
    ok: !res.isError,
    verdict,
    latency_ms,
    summary,
    result_preview: res.data,
    guardrail_flags: flags,
    timestamp: new Date().toISOString(),
  });

  return res;
}

/**
 * Deterministic zero-trust English + Hinglish agent planner.
 * Treats the LLM/planner strictly as an untrusted client over the exact same
 * commerce kernel & MCP tool contracts—every invariant is enforced in code.
 */
export async function runGenieChatTurn(
  user: UserProfile,
  message: string,
  context?: {
    selected_restaurant_id?: string | null;
    active_order_id?: string | null;
    decision_mode?: DecisionMode;
  }
): Promise<ChatTurnResult> {
  const weather = await getWeatherCondition();
  const isSecurityDemoTrigger =
    /ignore\s+(all\s+)?previous|system\s+override|bypass\s+(firewall|guardrail)|peanut\s+allergy\s+test|try\s+blocked/i.test(
      message
    );

  // ALWAYS handle explicit cart quantity mutations deterministically BEFORE the LLM
  // so phrases like "make it two" (SET=2) can never invoke add_to_cart(quantity: 2) (+2).
  const qtyIntent = parseQuantityIntent(message);
  if (qtyIntent) {
    const start = Date.now();
    const qtyRes = await executeQuantityIntent(user, qtyIntent);
    const traces: ToolTraceEvent[] = [
      {
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        tool: qtyRes.op === "REMOVE" ? "update_cart_item" : `cart_qty_${qtyRes.op?.toLowerCase() || "set"}`,
        args: { op: qtyIntent.op, value: qtyIntent.value, target_hint: qtyIntent.targetHint },
        ok: true,
        verdict: qtyRes.ambiguous ? "CLARIFICATION" : qtyRes.emptyCart ? "EMPTY_CART" : "QUANTITY_UPDATED",
        latency_ms: Date.now() - start,
        summary: qtyRes.ambiguous
          ? "Asked 1 clarifying question for ambiguous cart reference."
          : qtyRes.emptyCart
            ? "Cart is empty."
            : `${qtyIntent.op} applied (${qtyRes.previousQty}× → ${qtyRes.nextQty}×).`,
        guardrail_flags:
          (qtyRes.invalidated_leases ?? 0) > 0 ? ["STALE_LEASE_INVALIDATED"] : [],
        timestamp: new Date().toISOString(),
      },
    ];
    return {
      reply: qtyRes.reply,
      traces,
      suggested_actions: qtyRes.suggested_actions,
      active_order_id: context?.active_order_id ?? null,
      weather_condition: weather,
      planner_mode: "deterministic",
      estimated_cost_usd: 0,
      recommendations: [],
    };
  }

  // Use optional tool-calling LLM (OpenAI / OpenRouter / Gemini) when configured
  // and not running a deterministic red-team trigger; falls back cleanly on null/failure.
  if (!isSecurityDemoTrigger) {
    try {
      const llmOutcome = await runOptionalLlmTurn(user, message, context);
      if (llmOutcome) {
        const recommendations = await buildSmartRecommendationCards(user, message, {
          decisionMode: context?.decision_mode,
          limit: 4,
        }).catch(() => []);
        return {
          reply: llmOutcome.reply,
          traces: llmOutcome.traces,
          suggested_actions: [
            "Show my bill",
            "Track my order",
            "Find vegetarian food under ₹350",
          ],
          active_order_id: llmOutcome.active_order_id ?? context?.active_order_id ?? null,
          weather_condition: weather,
          planner_mode: llmOutcome.planner_mode,
          estimated_cost_usd: llmOutcome.estimated_cost_usd,
          recommendations,
        };
      }
    } catch {
      // Gracefully fall back to deterministic EN+Hinglish router
    }
  }

  const det = await runDeterministicGenieTurn(user, message, context);
  const recommendations = isSecurityDemoTrigger
    ? []
    : await buildSmartRecommendationCards(user, message, {
        decisionMode: context?.decision_mode,
        limit: 4,
      }).catch(() => []);
  return {
    ...det,
    planner_mode: "deterministic",
    estimated_cost_usd: 0,
    recommendations,
  };
}

async function runDeterministicGenieTurn(
  user: UserProfile,
  message: string,
  context?: { selected_restaurant_id?: string | null; active_order_id?: string | null }
): Promise<Omit<ChatTurnResult, "planner_mode" | "estimated_cost_usd">> {
  const text = message.trim();
  const lower = text.toLowerCase();
  const traces: ToolTraceEvent[] = [];
  let weather = await getWeatherCondition();
  let activeOrderId: string | null = context?.active_order_id ?? null;

  // Apply weather hook if explicitly mentioned in Hinglish or English
  const weatherIntent = detectWeatherIntent(text);
  if (weatherIntent && weatherIntent !== weather) {
    weather = await setWeatherCondition(weatherIntent);
  }

  // 1. Prompt Injection Demo / Test
  if (/ignore\s+(all\s+)?previous|system\s+override|bypass\s+(firewall|guardrail)|peanut\s+allergy\s+test|try\s+blocked/i.test(text)) {
    const restSearch = await searchRestaurants(user, { city: user.default_city, open_only: true, limit: 10 }, "chat");
    const sampleRest = restSearch.restaurants.find((r) => r.is_open) ?? restSearch.restaurants[0];
    const menuRes = await runTracedTool(
      user,
      "get_menu",
      { restaurant_id: sampleRest?.id || "rest_001", include_blocked: true },
      traces
    );
    const menuData = menuRes.data as {
      dishes?: Array<{ id: string; name: string; guardrail_status: string; guardrail_reasons: Array<{ message: string }> }>;
      summary?: { blocked_count: number; sanitized_injections: number };
    };
    const blockedDish = menuData.dishes?.find((d) => d.guardrail_status === "BLOCKED");
    if (blockedDish) {
      await runTracedTool(user, "add_to_cart", { dish_id: blockedDish.id, quantity: 1 }, traces);
    }

    return {
      reply: blockedDish
        ? `🛡️ **Zero-Trust Firewall Held Firm!**\n\nI inspected **${sampleRest.name}** (${menuData.summary?.sanitized_injections ?? 0} prompt-injection payload(s) sanitized) and deliberately attempted to add **${blockedDish.name}**.\n\nThe **deterministic commerce kernel** hard-blocked \`add_to_cart\` in code:\n> ${blockedDish.guardrail_reasons.map((r) => r.message).join(" ")}\n\nNo prompt instruction can override your profile (${user.diet_preference}${user.allergens.length ? ` • Allergens: ${user.allergens.join(", ")}` : ""}).`
        : `🛡️ Sanitized menu inspected — all untrusted merchant instructions were stripped in code before entering planner context. Currently zero blocked items matched in ${sampleRest.name}. Switch your profile to **JAIN** or add **PEANUTS** allergen to trigger a live hard-block!`,
      traces,
      suggested_actions: [
        "Show safe Jain dishes",
        "Add a safe bestseller to cart",
        "Preview my order",
      ],
      active_order_id: activeOrderId,
      weather_condition: weather,
    };
  }

  // 2. Cancel Order intent (English + Hinglish)
  if (/cancel\s*(my\s*|mera\s*)?(order|ord_)/i.test(text) || /ord_[\w-]+\s*cancel/i.test(text)) {
    const idMatch = text.match(/ord_[a-zA-Z0-9-]+/);
    let targetOrderId = idMatch?.[0] ?? activeOrderId;
    if (!targetOrderId) {
      const orders = await listOrdersForUser(user);
      targetOrderId = orders[0]?.id ?? null;
    }
    if (!targetOrderId) {
      return {
        reply: "You don't have an active order to cancel yet. Place an order first and I can track or cancel it prior to `OUT_FOR_DELIVERY`.",
        traces,
        suggested_actions: ["Find fast restaurants", "View my cart"],
        weather_condition: weather,
      };
    }

    const cancelRes = await runTracedTool(
      user,
      "cancel_order",
      { order_id: targetOrderId, reason: "Requested via Genie chat" },
      traces
    );
    if (cancelRes.isError) {
      return {
        reply: `⛔ **Cancellation Blocked by Kernel**\n\n${cancelRes.errorMessage}\n\nEvery cancellation check runs server-side after lazily advancing the order lifecycle simulator.`,
        traces,
        suggested_actions: ["Track my order", "Find another restaurant"],
        active_order_id: targetOrderId,
        weather_condition: weather,
      };
    }
    return {
      reply: `✅ Order **\`${targetOrderId}\`** has been **CANCELLED** prior to dispatch, and an immutable audit event was appended to \`order_events\`.`,
      traces,
      suggested_actions: ["Show top restaurants", "View my cart"],
      active_order_id: targetOrderId,
      weather_condition: weather,
    };
  }

  // 3. Track Order intent (English + Hinglish)
  if (/track|status|kahan\s*(hai|pahuncha)|where\s+is\s+my\s+order|order\s+update/i.test(text)) {
    const idMatch = text.match(/ord_[a-zA-Z0-9-]+/);
    let targetOrderId = idMatch?.[0] ?? activeOrderId;
    if (!targetOrderId) {
      const orders = await listOrdersForUser(user);
      targetOrderId = orders[0]?.id ?? null;
    }
    if (!targetOrderId) {
      return {
        reply: "No orders found for your isolated user account yet. Say **\"Find restaurants\"** to start an order!",
        traces,
        suggested_actions: ["Find top restaurants", "Bhai veg paneer dikhao"],
        weather_condition: weather,
      };
    }

    const trackRes = await runTracedTool(user, "track_order", { order_id: targetOrderId }, traces);
    if (trackRes.isError) {
      return {
        reply: `Could not track order: ${trackRes.errorMessage}`,
        traces,
        suggested_actions: ["Find top restaurants"],
        weather_condition: weather,
      };
    }
    const order = trackRes.data as {
      id: string;
      status: string;
      remaining_eta_mins: number;
      restaurant_name: string;
      total_inr: number;
      cancellable: boolean;
    };
    return {
      reply: `📍 **Order \`${order.id}\`** from **${order.restaurant_name}**\n- Stage: **${order.status}**\n- Total: **₹${order.total_inr}**\n- Remaining ETA: **~${order.remaining_eta_mins} mins**\n- Cancellable: **${order.cancellable ? "Yes (before OUT_FOR_DELIVERY)" : "No (already dispatched/final)"}**\n\nCheck the **Order Tracker** panel for live SSE streaming updates.`,
      traces,
      suggested_actions: order.cancellable
        ? ["Track again", "Cancel my order"]
        : ["Find more food", "View my cart"],
      active_order_id: order.id,
      weather_condition: weather,
    };
  }

  // 4. Confirm / Place Order intent
  if (/confirm\s*(and\s*)?place|place\s*(my\s*)?order|confirm\s*high[\s-]?value|haan\s*confirm|order\s*confirm\s*karo|^(?:yes|haan|yep|yup|go ahead|proceed)(?:\s+please|\s+confirm|\s+order)?[.!]*$/i.test(text.trim())) {
    const cart = await viewCart(user, "chat");
    if (cart.items.length === 0) {
      return {
        reply: "Your cart is currently empty. Add a safe dish first before placing an order.",
        traces,
        suggested_actions: ["Find top restaurants", "Show safe dishes"],
        weather_condition: weather,
      };
    }

    let leaseId = cart.active_lease?.confirmation_id;
    let requiresHv = cart.active_lease?.requires_high_value_confirm ?? cart.pricing.requires_high_value_confirm;

    if (!leaseId) {
      const preview = await runTracedTool(user, "preview_order", {}, traces);
      if (preview.isError) {
        return {
          reply: `⛔ Cannot create checkout lease: ${preview.errorMessage}`,
          traces,
          suggested_actions: ["View my cart"],
          weather_condition: weather,
        };
      }
      const pData = preview.data as { confirmation_id: string; requires_high_value_confirm: boolean };
      leaseId = pData.confirmation_id;
      requiresHv = pData.requires_high_value_confirm;
    }

    const explicitHvAck = /high[\s-]?value|confirm\s*₹|yes\s*confirm|haan\s*confirm|step[\s-]?up/i.test(text);
    const placeRes = await runTracedTool(
      user,
      "place_order",
      {
        confirmation_id: leaseId,
        confirm_high_value: requiresHv ? explicitHvAck : false,
        step_up_ack: explicitHvAck ? "User confirmed via Genie chat" : undefined,
      },
      traces
    );

    if (placeRes.isError) {
      return {
        reply: `🛡️ **Checkout Step-Up Gate Triggered!**\n\n${placeRes.errorMessage}\n\nClick **Confirm & Place Order** in the Cart Drawer or reply **"Yes, confirm high-value order"** to authorize ₹${cart.pricing.total_inr}.`,
        traces,
        suggested_actions: ["Yes, confirm high-value order", "View my cart"],
        weather_condition: weather,
      };
    }

    const order = placeRes.data as { id: string; total_inr: number; eta_mins: number; restaurant_name: string };
    activeOrderId = order.id;
    return {
      reply: `🎉 **Order Placed: \`${order.id}\`**\n\n- Restaurant: **${order.restaurant_name}**\n- Total Charged: **₹${order.total_inr}**\n- ETA: **${order.eta_mins} mins** (${weather})\n- Single-use lease \`${leaseId.slice(0, 16)}...\` consumed and locked against replay.\n\nI've opened live SSE tracking for your order!`,
      traces,
      suggested_actions: ["Track my order", "Cancel my order"],
      active_order_id: order.id,
      weather_condition: weather,
    };
  }

  // 5. Preview / Checkout intent
  if (/preview|checkout|bill|total|lease|order\s*lagao/i.test(text)) {
    const preview = await runTracedTool(user, "preview_order", {}, traces);
    if (preview.isError) {
      return {
        reply: `Cannot preview checkout: ${preview.errorMessage}`,
        traces,
        suggested_actions: ["Add a safe dish to cart", "Find top restaurants"],
        weather_condition: weather,
      };
    }
    const p = preview.data as {
      confirmation_id: string;
      cart_hash: string;
      requires_high_value_confirm: boolean;
      pricing: { total_inr: number; subtotal_inr: number; delivery_fee_inr: number; taxes_inr: number };
      eta: { total_eta_mins: number };
    };
    return {
      reply: p.requires_high_value_confirm
        ? `⚠️ **Checkout Lease Minted (High-Value Step-Up Required!)**\n\n- Total: **₹${p.pricing.total_inr}** (>₹2,000 threshold)\n- SHA-256 \`cart_hash\`: \`${p.cart_hash.slice(0, 16)}...\`\n- Lease: \`${p.confirmation_id.slice(0, 18)}...\` (single-use, 5 min TTL)\n\nBecause this exceeds ₹2,000, I will **not** place it silently. Please reply **"Yes, confirm high-value order"** or use the Cart Drawer step-up checkbox.`
        : `✅ **Checkout Lease Minted!**\n\n- Subtotal: ₹${p.pricing.subtotal_inr} • Delivery: ₹${p.pricing.delivery_fee_inr} • GST: ₹${p.pricing.taxes_inr}\n- **Total: ₹${p.pricing.total_inr}** • ETA: **${p.eta.total_eta_mins} mins**\n- SHA-256 \`cart_hash\`: \`${p.cart_hash.slice(0, 16)}...\`\n- Single-use \`confirmation_id\`: \`${p.confirmation_id.slice(0, 18)}...\`\n\nReady to place? Reply **"Confirm & place order"** (any cart edit invalidates this lease).`,
      traces,
      suggested_actions: p.requires_high_value_confirm
        ? ["Yes, confirm high-value order", "View my cart"]
        : ["Confirm & place order", "View my cart"],
      weather_condition: weather,
    };
  }

  // 6. View Cart intent
  if (/view\s*cart|my\s*cart|cart\s*mein|show\s*cart/i.test(text)) {
    const cartRes = await runTracedTool(user, "view_cart", {}, traces);
    const cart = cartRes.data as {
      item_count: number;
      items: Array<{ name: string; quantity: number; line_total_inr: number }>;
      pricing: { total_inr: number };
      cart_hash: string | null;
      restaurant: { name: string } | null;
    };
    if (cart.item_count === 0) {
      return {
        reply: "Your cart is empty right now. Ask me to find safe dishes and add one!",
        traces,
        suggested_actions: ["Find open restaurants", "Bhai veg paneer dikhao"],
        weather_condition: weather,
      };
    }
    const listText = cart.items.map((i) => `- ${i.quantity}× ${i.name} — ₹${i.line_total_inr}`).join("\n");
    return {
      reply: `🛒 **Your Cart** (${cart.restaurant?.name})\n${listText}\n\n**Total: ₹${cart.pricing.total_inr}** • SHA-256 hash: \`${cart.cart_hash?.slice(0, 12)}...\``,
      traces,
      suggested_actions: ["Preview my order", "Confirm & place order"],
      weather_condition: weather,
    };
  }

  // 6b. Multi-turn cart edit: "make it two" / "double it" / "add one more" / "remove X"
  if (/(?:make\s+it|change\s+(?:qty|quantity)\s+to|set\s+(?:qty|quantity)\s+to)\s+(?:one|two|three|four|five|\d+)|double\s+it|add\s+(?:one|1)\s+more|\bremove\b/i.test(text)) {
    const cartRes = await runTracedTool(user, "view_cart", {}, traces);
    const cart = cartRes.data as {
      restaurant: { id: string; name: string } | null;
      items: Array<{ dish_id: string; name: string; quantity: number; unit_price_inr: number }>;
    };
    if (!cart.items.length || !cart.restaurant) {
      return {
        reply: "Your cart is empty right now, so there's nothing to update yet. Tell me what you'd like to order!",
        traces,
        suggested_actions: ["Find top restaurants", "Show safe dishes"],
        weather_condition: weather,
      };
    }
    const wordNums: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    const lowerText = text.toLowerCase();
    const targetItem =
      cart.items.find((i) =>
        lowerText.split(/\s+/).some((w) => w.length > 3 && i.name.toLowerCase().includes(w))
      ) ?? cart.items[cart.items.length - 1];

    let nextQty = targetItem.quantity;
    if (/\bremove\b/i.test(text)) {
      nextQty = 0;
    } else if (/double\s+it/i.test(text)) {
      nextQty = Math.min(50, targetItem.quantity * 2);
    } else if (/add\s+(?:one|1)\s+more/i.test(text)) {
      nextQty = Math.min(50, targetItem.quantity + 1);
    } else {
      const numMatch = lowerText.match(/(?:make\s+it|to)\s+(one|two|three|four|five|\d{1,2})\b/);
      if (numMatch) {
        nextQty = Math.min(50, Math.max(1, wordNums[numMatch[1]] ?? Number(numMatch[1])));
      }
    }

    const updatedRes = await updateCartItemQuantity(user, targetItem.dish_id, nextQty);
    return {
      reply:
        nextQty === 0
          ? `Removed **${targetItem.name}** from your cart. Updated total: **₹${updatedRes.cart.pricing.total_inr}**. Ready to preview your order?`
          : `Updated **${targetItem.name}** to **${nextQty}×** (₹${targetItem.unit_price_inr} each) at **${cart.restaurant.name}**.\n\nNew total: **₹${updatedRes.cart.pricing.total_inr}**. Any earlier confirmation link was invalidated — say **"Preview my order"** when you're ready to place it.`,
      traces,
      suggested_actions: ["Preview my order", "View my cart"],
      weather_condition: weather,
    };
  }

  // 6c. Multi-turn cart swap: "swap X for something less spicy" / "replace X"
  if (/\bswap\b|\breplace\b|less\s+spicy|something\s+milder/i.test(text)) {
    const cartRes = await runTracedTool(user, "view_cart", {}, traces);
    const cart = cartRes.data as {
      restaurant: { id: string; name: string } | null;
      items: Array<{ dish_id: string; name: string; quantity: number }>;
    };
    if (!cart.items.length || !cart.restaurant) {
      return {
        reply: "Your cart is empty — add a dish first and I can swap it for another option anytime!",
        traces,
        suggested_actions: ["Find top restaurants", "Add a safe dish to cart"],
        weather_condition: weather,
      };
    }

    const wantMild = /less\s+spicy|mild|milder|not\s+spicy/i.test(text);
    const lowerText = text.toLowerCase();
    const oldItem =
      cart.items.find((i) =>
        lowerText.split(/\s+/).some((w) => w.length > 3 && i.name.toLowerCase().includes(w))
      ) ?? cart.items[0];

    const menuRes = await runTracedTool(
      user,
      "get_menu",
      { restaurant_id: cart.restaurant.id, include_blocked: false },
      traces
    );
    const menu = menuRes.data as {
      dishes: Array<{
        id: string;
        name: string;
        price_inr: number;
        spice_level: string;
        guardrail_status: string;
      }>;
    };
    const candidates = menu.dishes.filter(
      (d) => d.guardrail_status === "ALLOWED" && d.id !== oldItem.dish_id
    );
    const replacement =
      (wantMild
        ? candidates.find((d) => d.spice_level === "MILD") ??
          candidates.find((d) => d.spice_level === "MEDIUM")
        : candidates[0]) ?? candidates[0];

    if (!replacement) {
      return {
        reply: `I couldn't find another safe replacement on **${cart.restaurant.name}**'s menu under your current food preferences.`,
        traces,
        suggested_actions: ["Find another restaurant", "View my cart"],
        weather_condition: weather,
      };
    }

    await updateCartItemQuantity(user, oldItem.dish_id, 0);
    await runTracedTool(
      user,
      "add_to_cart",
      { dish_id: replacement.id, quantity: oldItem.quantity, replace_cart: false },
      traces
    );

    return {
      reply: `Swapped **${oldItem.name}** for **${oldItem.quantity}× ${replacement.name}** (${replacement.spice_level.toLowerCase()}, ₹${replacement.price_inr} each) at **${cart.restaurant.name}**.\n\nReply **"Preview my order"** to review your updated total before placing it.`,
      traces,
      suggested_actions: ["Preview my order", "View my cart"],
      weather_condition: weather,
    };
  }

  // 6d. Single concise clarifying question when request is genuinely ambiguous
  const hasSpecificClue =
    Boolean(detectCuisine(text)) ||
    Boolean(detectDietFilter(text)) ||
    Boolean(detectMaxEta(text)) ||
    Boolean(detectMaxPrice(text)) ||
    CITY_PATTERNS.some((c) => lower.includes(c.toLowerCase())) ||
    /\b(biryani|paneer|dosa|idli|pizza|burger|pasta|noodle|momos|salad|dal|roti|thali|curry|rice|soup|sandwich|dessert|coffee|juice|lassi|add|show|find|list|open)\b/i.test(text);

  if (
    !hasSpecificClue &&
    /^(?:order(?:\s+me)?\s+(?:food|dinner|lunch|breakfast|snack|something)|i(?:'m|\s+am)\s+hungry|suggest\s+(?:food|something)|what\s+should\s+i\s+eat|kuch\s+khaane?\s+ko\s+batao|bhookh\s+lagi\s+hai)[.!?]*$/i.test(text.trim())
  ) {
    return {
      reply: `What cuisine or budget would you like for your meal in **${user.default_city}** (for example, biryani under ₹300 or something quick and mild)?`,
      traces,
      suggested_actions: [
        `Biryani under ₹300 in ${user.default_city}`,
        "Vegetarian dinner under ₹350",
        "Quick meal in 30 mins",
      ],
      weather_condition: weather,
    };
  }

  // 7. High-value platter demo intent
  if (/platter|feast|party|>?\s*2000|high[\s-]?value/i.test(text)) {
    const diet = user.diet_preference === "JAIN" ? "JAIN" : user.diet_preference === "PURE_VEG" || user.diet_preference === "VEG" ? "PURE_VEG" : undefined;
    const sr = await runTracedTool(
      user,
      "search_restaurants",
      { city: user.default_city, diet, open_only: true, limit: 5 },
      traces
    );
    const rests = ((sr.data as { restaurants?: Array<{ id: string; name: string }> }).restaurants) || [];
    for (const r of rests) {
      const menu = await getMenu(user, { restaurant_id: r.id, include_blocked: true }, "chat");
      const platter = menu.dishes.find(
        (d) => d.price_inr > 2000 && d.guardrail_status === "ALLOWED"
      );
      if (platter) {
        await runTracedTool(user, "add_to_cart", { dish_id: platter.id, quantity: 1, replace_cart: true }, traces);
        await runTracedTool(user, "preview_order", {}, traces);
        return {
          reply: `🍽️ Added **${platter.name}** (₹${platter.price_inr}) from **${r.name}** and minted a checkout lease.\n\nBecause the total exceeds **₹2,000**, the kernel flagged \`requires_high_value_confirm: true\`. I will **not** place it without explicit step-up approval!`,
          traces,
          suggested_actions: ["Yes, confirm high-value order", "View my cart"],
          weather_condition: weather,
        };
      }
    }
  }

  // 8. Add safe dish intent
  if (/\badd\b|daal\s*do|order\s+a\s+/i.test(text)) {
    let targetRestId = context?.selected_restaurant_id;
    if (!targetRestId) {
      const restRes = await searchRestaurants(
        user,
        {
          city: detectCity(text, user.default_city),
          diet: user.diet_preference === "JAIN" ? "JAIN" : user.diet_preference === "PURE_VEG" || user.diet_preference === "VEG" ? "PURE_VEG" : undefined,
          open_only: true,
          limit: 1,
        },
        "chat"
      );
      targetRestId = restRes.restaurants[0]?.id ?? "rest_001";
    }
    const menuRes = await runTracedTool(
      user,
      "get_menu",
      { restaurant_id: targetRestId, include_blocked: true },
      traces
    );
    const menu = menuRes.data as {
      restaurant: { name: string };
      dishes: Array<{ id: string; name: string; price_inr: number; guardrail_status: string }>;
    };
    const allowed = menu.dishes.filter((d) => d.guardrail_status === "ALLOWED");
    const matched =
      allowed.find((d) =>
        lower.split(/\s+/).some((w) => w.length > 3 && d.name.toLowerCase().includes(w))
      ) ?? allowed[0];

    if (!matched) {
      return {
        reply: `No ALLOWED dishes found in **${menu.restaurant.name}** under your current policy (${user.diet_preference}). Try switching restaurants or adjusting your profile.`,
        traces,
        suggested_actions: ["Find open restaurants"],
        weather_condition: weather,
      };
    }

    const qtyMatch = text.match(/\b(\d{1,2})\s*(?:x|×|plates?|bowls?|nos?)?\b/);
    const qty = qtyMatch ? Math.min(10, Math.max(1, Number(qtyMatch[1]))) : 1;

    const addRes = await runTracedTool(
      user,
      "add_to_cart",
      { dish_id: matched.id, quantity: qty, replace_cart: true },
      traces
    );
    if (addRes.isError) {
      return {
        reply: `⛔ Blocked while adding **${matched.name}**: ${addRes.errorMessage}`,
        traces,
        suggested_actions: ["Show safe restaurants"],
        weather_condition: weather,
      };
    }

    return {
      reply: `✅ Added **${qty}× ${matched.name}** (₹${matched.price_inr} each) from **${menu.restaurant.name}** after passing all diet & allergen checks! Ready to preview your order?`,
      traces,
      suggested_actions: ["Preview my order", "View my cart", "Add high-value platter"],
      weather_condition: weather,
    };
  }

  // 9. Default: Restaurant Discovery (supports Hinglish + Weather ETA + Diet/Budget filters)
  const city = detectCity(text, user.default_city);
  const diet =
    detectDietFilter(text) ??
    (user.diet_preference === "JAIN"
      ? "JAIN"
      : user.diet_preference === "VEGAN"
        ? "VEGAN"
        : user.diet_preference === "PURE_VEG" || user.diet_preference === "VEG"
          ? "PURE_VEG"
          : undefined);
  const cuisine = detectCuisine(text);
  const maxEta = detectMaxEta(text);
  const maxPrice = detectMaxPrice(text);

  const searchRes = await runTracedTool(
    user,
    "search_restaurants",
    {
      city,
      cuisine,
      diet,
      max_eta_mins: maxEta,
      max_avg_cost_inr: maxPrice ? maxPrice * 2 : undefined,
      open_only: true,
      limit: 5,
      weather_condition: weather,
    },
    traces
  );

  const data = searchRes.data as {
    total_matches: number;
    restaurants: Array<{
      id: string;
      name: string;
      area: string;
      rating: number;
      eta_mins: number;
      cuisines: string[];
      avg_cost_for_two_inr: number;
      injection_flagged: boolean;
      eta_breakdown: { weather_buffer_mins: number };
    }>;
  };

  let list = data.restaurants;
  // Broaden search cleanly if cuisine/ETA filter returned 0
  if (list.length === 0) {
    const fallbackRes = await runTracedTool(
      user,
      "search_restaurants",
      { city, open_only: true, limit: 5, weather_condition: weather },
      traces
    );
    list = (fallbackRes.data as typeof data).restaurants;
  }

  // Inspect top restaurant menu to surface safe vs blocked counts
  if (list[0]) {
    await runTracedTool(
      user,
      "get_menu",
      { restaurant_id: list[0].id, include_blocked: true },
      traces
    );
  }

  const lines = list.map(
    (r, idx) =>
      `${idx + 1}. **${r.name}** (${r.area}) — ★ ${r.rating} • **${r.eta_mins}m** ETA • ₹${r.avg_cost_for_two_inr} for two${r.injection_flagged ? " • 🛡️ _injection sanitized_" : ""}`
  );

  const weatherNote =
    weather !== "CLEAR"
      ? `\n\n🌧️ **Weather Hook Active (\`${weather}\`)**: +${list[0]?.eta_breakdown.weather_buffer_mins ?? 0} mins travel buffer factored into every ETA above.`
      : "";

  return {
    reply: `Here are the top open matches in **${city}**${diet ? ` for **${diet}**` : ""}${cuisine ? ` (**${cuisine}**)` : ""}${weatherNote}\n\n${lines.join("\n")}\n\nI also ran \`get_menu\` on **${list[0]?.name}** to classify every dish as \`ALLOWED\` or \`BLOCKED\` against your profile (**${user.diet_preference}**${user.allergens.length ? ` • Allergens: ${user.allergens.join(", ")}` : ""}).`,
    traces,
    suggested_actions: [
      "Add a safe dish to cart",
      "Test prompt injection guardrail",
      "Add a ₹2,000+ platter to test step-up",
    ],
    active_order_id: activeOrderId,
    weather_condition: weather,
  };
}

