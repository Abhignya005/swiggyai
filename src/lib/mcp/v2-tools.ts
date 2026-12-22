import { z } from "zod";
import { getSpendingAnalytics } from "../commerce/analytics";
import { optimizeMealBudget } from "../commerce/budget-optimizer";
import { explainDishRecommendation } from "../commerce/explainer";
import { createOrderGroup, joinOrderGroup, optimizeOrderGroup } from "../commerce/groups";
import { getWeatherCondition } from "../commerce/kernel";
import { getDishNutrition } from "../commerce/nutrition";
import { findSafeSubstitutes } from "../commerce/substitutes";
import { predictDeliveryEta } from "../ml/eta-predictor";
import { hybridSearchDishes } from "../rag/hybrid";
import { listUserPreferences, upsertUserPreference } from "../commerce/preferences";
import { upsertNotificationSubscription } from "../commerce/notifications";
import type { McpToolDefinition } from "./tools";

export const MCP_V2_TOOLS: McpToolDefinition[] = [
  {
    name: "semantic_search_food",
    description: "Hybrid RAG food discovery (keyword + semantic vector + RRF) with hard diet/allergen/open filters.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string" },
        city: { type: "string" },
        max_price_inr: { type: "integer" },
        mode: { type: "string", enum: ["hybrid", "keyword", "vector"] },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
    schema: z.object({
      query: z.string().min(1),
      city: z.string().optional(),
      max_price_inr: z.number().int().min(10).optional(),
      mode: z.enum(["hybrid", "keyword", "vector"]).optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    execute: async (user, args) => {
      const a = args as { query: string; city?: string; max_price_inr?: number; mode?: "hybrid" | "keyword" | "vector"; limit?: number };
      return hybridSearchDishes(user, { ...a, open_only: true, weather_condition: await getWeatherCondition() });
    },
  },
  {
    name: "explain_recommendation",
    description: "Grounded explanation with structured reason codes, ingredient graph uncertainty, and nutrition verification.",
    inputSchema: {
      type: "object",
      required: ["dish_id"],
      properties: {
        dish_id: { type: "string" },
        budget_inr: { type: "number" },
      },
      additionalProperties: false,
    },
    schema: z.object({ dish_id: z.string().min(1), budget_inr: z.number().positive().optional() }),
    execute: (user, args) => {
      const a = args as { dish_id: string; budget_inr?: number };
      return explainDishRecommendation(user, a.dish_id, a.budget_inr);
    },
  },
  {
    name: "optimize_meal_budget",
    description: "Integer-paise DP knapsack / greedy optimizer returning best meal combo within budget incl. delivery & 5% GST.",
    inputSchema: {
      type: "object",
      required: ["budget_inr"],
      properties: {
        budget_inr: { type: "number", minimum: 80 },
        city: { type: "string" },
        query: { type: "string" },
        people_count: { type: "integer", minimum: 1, maximum: 12 },
      },
      additionalProperties: false,
    },
    schema: z.object({
      budget_inr: z.number().min(80),
      city: z.string().optional(),
      query: z.string().optional().default("meal"),
      people_count: z.number().int().min(1).max(12).optional().default(1),
    }),
    execute: async (user, args) => {
      const a = args as { budget_inr: number; city?: string; query: string; people_count: number };
      const weather = await getWeatherCondition();
      const rag = await hybridSearchDishes(user, {
        query: a.query,
        city: a.city || user.default_city,
        max_price_inr: a.budget_inr,
        open_only: true,
        limit: 40,
        weather_condition: weather,
      });
      return optimizeMealBudget({
        candidates: rag.results.map((r) => ({
          id: r.dish_id,
          restaurant_id: r.restaurant_id,
          restaurant_name: r.restaurant_name,
          name: r.name,
          category: r.category,
          price_inr: r.price_inr,
          diet_tag: r.diet_tag,
          is_bestseller: r.reason_codes.includes("BESTSELLER"),
        })),
        budget_inr: a.budget_inr,
        people_count: a.people_count,
        weather_condition: weather,
      });
    },
  },
  {
    name: "create_group_order",
    description: "Create a collaborative group order with invite code and shared budget.",
    inputSchema: {
      type: "object",
      required: ["name", "total_budget_inr"],
      properties: {
        name: { type: "string" },
        city: { type: "string" },
        total_budget_inr: { type: "number" },
      },
      additionalProperties: false,
    },
    schema: z.object({ name: z.string().min(1).max(80), city: z.string().optional(), total_budget_inr: z.number().min(100) }),
    execute: (user, args) => createOrderGroup(user, args as { name: string; city?: string; total_budget_inr: number }),
  },
  {
    name: "join_group_order",
    description: "Join a group order using invite code and private dietary/allergen constraints.",
    inputSchema: {
      type: "object",
      required: ["invite_code"],
      properties: {
        invite_code: { type: "string" },
        display_name: { type: "string" },
        individual_budget_inr: { type: "number" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      invite_code: z.string().min(4),
      display_name: z.string().optional(),
      individual_budget_inr: z.number().min(0).optional(),
    }),
    execute: (user, args) => joinOrderGroup(user, args as { invite_code: string; display_name?: string; individual_budget_inr?: number }),
  },
  {
    name: "optimize_group_order",
    description: "Find a single open restaurant satisfying every group participant's hard constraints within shared budget.",
    inputSchema: {
      type: "object",
      required: ["group_id"],
      properties: { group_id: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ group_id: z.string().min(1) }),
    execute: async (user, args) =>
      optimizeOrderGroup(user, (args as { group_id: string }).group_id, await getWeatherCondition()),
  },
  {
    name: "get_nutrition_information",
    description: "Get sourced nutrition metadata for a dish with explicit verification_status and uncertainty notes.",
    inputSchema: {
      type: "object",
      required: ["dish_id"],
      properties: { dish_id: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ dish_id: z.string().min(1) }),
    execute: (_user, args) => getDishNutrition((args as { dish_id: string }).dish_id),
  },
  {
    name: "find_food_substitutes",
    description: "Find safe allergen/diet-compatible dish substitutes (requires explicit user approval before cart edits).",
    inputSchema: {
      type: "object",
      required: ["dish_id"],
      properties: {
        dish_id: { type: "string" },
        max_price_inr: { type: "number" },
        limit: { type: "integer", minimum: 1, maximum: 10 },
      },
      additionalProperties: false,
    },
    schema: z.object({
      dish_id: z.string().min(1),
      max_price_inr: z.number().positive().optional(),
      limit: z.number().int().min(1).max(10).optional(),
    }),
    execute: (user, args) => {
      const a = args as { dish_id: string; max_price_inr?: number; limit?: number };
      return findSafeSubstitutes(user, a.dish_id, { max_price_inr: a.max_price_inr, limit: a.limit });
    },
  },
  {
    name: "get_spending_summary",
    description: "Customer-isolated spending analytics across real orders (excludes cancelled orders).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => getSpendingAnalytics(user),
  },
  {
    name: "manage_user_preferences",
    description: "Read or save consent-based personalization preferences (hard diet/allergen rules always override).",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "set"] },
        pref_type: { type: "string", enum: ["CUISINE", "RESTAURANT", "SPICE", "DISLIKE", "BUDGET", "MEAL_TIME", "SETTING"] },
        pref_key: { type: "string" },
        pref_value: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      action: z.enum(["list", "set"]).default("list"),
      pref_type: z.enum(["CUISINE", "RESTAURANT", "SPICE", "DISLIKE", "BUDGET", "MEAL_TIME", "SETTING"]).optional(),
      pref_key: z.string().optional(),
      pref_value: z.string().optional(),
    }),
    execute: (user, args) => {
      const a = args as { action: "list" | "set"; pref_type?: "CUISINE" | "RESTAURANT" | "SPICE" | "DISLIKE" | "BUDGET" | "MEAL_TIME" | "SETTING"; pref_key?: string; pref_value?: string };
      if (a.action === "set" && a.pref_type && a.pref_key && a.pref_value) {
        return upsertUserPreference(user, { pref_type: a.pref_type, pref_key: a.pref_key, pref_value: a.pref_value });
      }
      return listUserPreferences(user);
    },
  },
  {
    name: "estimate_delivery_time",
    description: "Predictive ETA with 80% interval (synthetic regression model with deterministic fallback).",
    inputSchema: {
      type: "object",
      required: ["avg_prep_mins", "distance_km"],
      properties: {
        avg_prep_mins: { type: "number" },
        distance_km: { type: "number" },
        item_count: { type: "integer" },
        weather_condition: { type: "string", enum: ["CLEAR", "LIGHT_RAIN", "HEAVY_RAIN", "STORM"] },
      },
      additionalProperties: false,
    },
    schema: z.object({
      avg_prep_mins: z.number().min(5).max(120),
      distance_km: z.number().min(0.2).max(30),
      item_count: z.number().int().min(1).max(50).optional(),
      weather_condition: z.enum(["CLEAR", "LIGHT_RAIN", "HEAVY_RAIN", "STORM"]).optional(),
    }),
    execute: (_user, args) => predictDeliveryEta(args as { avg_prep_mins: number; distance_km: number; item_count?: number; weather_condition?: "CLEAR" | "LIGHT_RAIN" | "HEAVY_RAIN" | "STORM" }),
  },
  {
    name: "manage_notification_preferences",
    description: "Configure opt-in in-app notification subscriptions (respects quiet hours and cooldowns).",
    inputSchema: {
      type: "object",
      required: ["event_type"],
      properties: {
        event_type: { type: "string", enum: ["RESTAURANT_REOPEN", "DISH_AVAILABLE", "PRICE_CHANGE", "BUDGET_THRESHOLD", "MEAL_REMINDER", "ORDER_STATUS"] },
        enabled: { type: "boolean" },
        cooldown_minutes: { type: "integer" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      event_type: z.enum(["RESTAURANT_REOPEN", "DISH_AVAILABLE", "PRICE_CHANGE", "BUDGET_THRESHOLD", "MEAL_REMINDER", "ORDER_STATUS"]),
      enabled: z.boolean().optional(),
      cooldown_minutes: z.number().int().min(5).max(1440).optional(),
    }),
    execute: (user, args) =>
      upsertNotificationSubscription(user, args as { event_type: "RESTAURANT_REOPEN" | "DISH_AVAILABLE" | "PRICE_CHANGE" | "BUDGET_THRESHOLD" | "MEAL_REMINDER" | "ORDER_STATUS"; enabled?: boolean; cooldown_minutes?: number }),
  },
];

