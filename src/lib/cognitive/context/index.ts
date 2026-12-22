import { ensureDatabaseReady } from "../../db";
import { getWeatherCondition, viewCart } from "../../commerce/kernel";
import type { UserProfile } from "../../types";
import { getUserConsent } from "../core/consent";
import type { CognitiveContext, ConstraintSet, ContextSignal } from "../core/types";

export function detectExpressedMood(text: string): {
  mood: string | null;
  soft_boosts: string[];
  note: string;
} {
  const lower = text.toLowerCase();
  if (/\b(tired|exhausted|long day|sleepy|drained|after college|after work)\b/i.test(lower)) {
    return {
      mood: "TIRED_COMFORT",
      soft_boosts: ["comfort", "simple", "quick", "warm"],
      note: "Prioritizing convenient, comforting options within your budget.",
    };
  }
  if (/\b(celebrat|party|birthday|promotion|anniversary|festive)\b/i.test(lower)) {
    return {
      mood: "CELEBRATION",
      soft_boosts: ["biryani", "platter", "dessert", "special"],
      note: "Highlighting celebratory dishes and sharing platters within your rules.",
    };
  }
  if (/\b(busy|rush|hurry|quick|meeting|15 min|fast)\b/i.test(lower)) {
    return {
      mood: "BUSY_QUICK",
      soft_boosts: ["fast", "bowl", "dosa", "sandwich"],
      note: "Prioritizing low-ETA options.",
    };
  }
  if (/\b(new|adventure|surprise|explore|different)\b/i.test(lower)) {
    return {
      mood: "EXPLORATORY",
      soft_boosts: ["thai", "coastal", "fusion"],
      note: "Including novel cuisines matching your safety profile.",
    };
  }
  return { mood: null, soft_boosts: [], note: "No explicit mood signal detected." };
}

export async function gatherCognitiveContext(
  user: UserProfile,
  requestId: string,
  constraints: ConstraintSet,
  options: {
    query?: string;
    explicit_mood?: string;
    meal_occasion?: string;
    timezone?: string;
  } = {}
): Promise<CognitiveContext> {
  const consent = await getUserConsent(user.id);
  const now = new Date();
  const hour = now.getHours();
  const timeOfDay: CognitiveContext["time_of_day"] =
    hour < 11 ? "MORNING" : hour < 16 ? "AFTERNOON" : hour < 22 ? "EVENING" : "LATE_NIGHT";
  const dayOfWeek = now.toLocaleDateString("en-US", { weekday: "long" });
  const timezone = options.timezone || "Asia/Kolkata";

  const signals: ContextSignal[] = [
    {
      key: "time_of_day",
      value: timeOfDay,
      source: "system_clock",
      timestamp: now.toISOString(),
      freshness: "LIVE",
      consent_scope: "CORE",
    },
    {
      key: "day_of_week",
      value: dayOfWeek,
      source: "system_clock",
      timestamp: now.toISOString(),
      freshness: "LIVE",
      consent_scope: "CORE",
    },
  ];

  const weather = consent.weather_context ? await getWeatherCondition() : "CLEAR";
  signals.push({
    key: "weather",
    value: weather,
    source: consent.weather_context ? "runtime_weather_hook" : "disabled_by_consent",
    timestamp: now.toISOString(),
    freshness: consent.weather_context ? "LIVE" : "DEFAULT",
    consent_scope: "weather_context",
  });

  const cart = await viewCart(user, "rest");
  signals.push({
    key: "cart_total_inr",
    value: cart.pricing.total_inr,
    source: "commerce_kernel_cart",
    timestamp: now.toISOString(),
    freshness: "LIVE",
    consent_scope: "CORE",
  });

  let expressedMood: string | null = null;
  if (consent.mood_awareness) {
    if (options.explicit_mood) {
      expressedMood = options.explicit_mood;
    } else if (options.query) {
      expressedMood = detectExpressedMood(options.query).mood;
    }
    if (expressedMood) {
      signals.push({
        key: "expressed_mood",
        value: expressedMood,
        source: options.explicit_mood ? "user_selector" : "conversational_cue",
        timestamp: now.toISOString(),
        freshness: "LIVE",
        consent_scope: "mood_awareness",
      });
    }
  }

  // Check most recent order restaurant for "not yesterday's restaurant" awareness
  const db = await ensureDatabaseReady();
  const recentOrder = await db.get<{ restaurant_id: string; restaurant_name: string }>(
    "SELECT restaurant_id, restaurant_name FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 1",
    [user.id]
  );
  if (recentOrder && consent.contextual_recommendations) {
    signals.push({
      key: "last_ordered_restaurant",
      value: recentOrder.restaurant_name,
      source: "order_history",
      timestamp: now.toISOString(),
      freshness: "RECENT",
      consent_scope: "contextual_recommendations",
    });
  }

  return {
    request_id: requestId,
    user_id: user.id,
    time_of_day: timeOfDay,
    day_of_week: dayOfWeek,
    timezone,
    weather,
    city: constraints.city || user.default_city,
    cart_item_count: cart.item_count,
    cart_total_inr: cart.pricing.total_inr,
    expressed_mood: expressedMood,
    meal_occasion: options.meal_occasion || null,
    signals,
    constraints,
  };
}

