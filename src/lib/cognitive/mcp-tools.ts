import crypto from "node:crypto";
import { z } from "zod";
import { canManageRestaurant } from "../auth/rbac";
import { runCognitiveExecutive } from "../cognitive/core/executive";
import { gatherCognitiveContext } from "../cognitive/context";
import { discoverNovelFoods } from "../cognitive/curiosity";
import { simulateWhatIfScenario } from "../cognitive/imagination";
import { submitFoodFeedback } from "../cognitive/learning";
import { generateMealPlan } from "../cognitive/lifestyle/planner";
import { searchCognitiveMemories, storeCognitiveMemory } from "../cognitive/memory";
import { getMerchantIntelligence } from "../cognitive/merchant-intelligence";
import { listPantryItems, recommendPantryRecipes, upsertPantryItem } from "../cognitive/pantry";
import { handleRecoveryEvent } from "../cognitive/recovery";
import { getTasteProfile, updateTasteProfile } from "../cognitive/taste-twin";
import type { McpToolDefinition } from "../mcp/tools";

export const MCP_V3_COGNITIVE_TOOLS: McpToolDefinition[] = [
  {
    name: "get_taste_profile",
    description: "Retrieve the authenticated user's Digital Taste Twin profile and preference vectors.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => getTasteProfile(user.id),
  },
  {
    name: "update_taste_preferences",
    description: "Update explicit soft taste preferences (spiciness, cuisines, comfort budget). Never modifies hard diet/allergen rules.",
    inputSchema: {
      type: "object",
      properties: {
        spiciness: { type: "number", minimum: 0, maximum: 1 },
        sweetness: { type: "number", minimum: 0, maximum: 1 },
        familiarity_vs_novelty: { type: "number", minimum: 0, maximum: 1 },
        budget_comfort_inr: { type: "integer", minimum: 50, maximum: 10000 },
        preferred_cuisines: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    schema: z.object({
      spiciness: z.number().min(0).max(1).optional(),
      sweetness: z.number().min(0).max(1).optional(),
      familiarity_vs_novelty: z.number().min(0).max(1).optional(),
      budget_comfort_inr: z.number().int().min(50).max(10000).optional(),
      preferred_cuisines: z.array(z.string()).optional(),
    }),
    execute: (user, args) =>
      updateTasteProfile(user.id, { ...(args as Record<string, unknown>), source_type: "EXPLICIT" }),
  },
  {
    name: "search_episodic_memory",
    description: "Search the authenticated user's consented cognitive memories (Semantic, Episodic, Procedural, Negative, Prospective).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 30 },
      },
      additionalProperties: false,
    },
    schema: z.object({ query: z.string().optional(), limit: z.number().int().min(1).max(30).optional() }),
    execute: (user, args) => {
      const a = args as { query?: string; limit?: number };
      return searchCognitiveMemories(user.id, a);
    },
  },
  {
    name: "manage_cognitive_memory",
    description: "Store a consented user memory record (screened by GenieGuard against memory poisoning).",
    inputSchema: {
      type: "object",
      required: ["memory_type", "title", "content"],
      properties: {
        memory_type: { type: "string", enum: ["SEMANTIC", "EPISODIC", "PROCEDURAL", "NEGATIVE", "PROSPECTIVE"] },
        title: { type: "string" },
        content: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      memory_type: z.enum(["SEMANTIC", "EPISODIC", "PROCEDURAL", "NEGATIVE", "PROSPECTIVE"]),
      title: z.string().min(1).max(140),
      content: z.string().min(1).max(600),
    }),
    execute: (user, args) => {
      const a = args as {
        memory_type: "SEMANTIC" | "EPISODIC" | "PROCEDURAL" | "NEGATIVE" | "PROSPECTIVE";
        title: string;
        content: string;
      };
      return storeCognitiveMemory({ user_id: user.id, ...a, source: "mcp" });
    },
  },
  {
    name: "submit_food_feedback",
    description: "Record consented post-meal feedback to refine soft taste dimensions.",
    inputSchema: {
      type: "object",
      required: ["taste_rating"],
      properties: {
        dish_id: { type: "string" },
        dish_name: { type: "string" },
        taste_rating: { type: "integer", minimum: 1, maximum: 5 },
        spice_fit: { type: "string", enum: ["TOO_MILD", "JUST_RIGHT", "TOO_SPICY"] },
      },
      additionalProperties: false,
    },
    schema: z.object({
      dish_id: z.string().optional(),
      dish_name: z.string().optional(),
      taste_rating: z.number().int().min(1).max(5),
      spice_fit: z.enum(["TOO_MILD", "JUST_RIGHT", "TOO_SPICY"]).optional(),
    }),
    execute: (user, args) =>
      submitFoodFeedback({ user_id: user.id, ...(args as { taste_rating: number }) }),
  },
  {
    name: "get_current_food_context",
    description: "Inspect GenieSense active contextual signals (time, weather, cart, mood, active constraints).",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false },
    schema: z.object({ query: z.string().optional() }),
    execute: (user, args) => {
      const a = args as { query?: string };
      return gatherCognitiveContext(user, `ctx_${crypto.randomUUID().slice(0, 8)}`, {
        diet_preference: user.diet_preference,
        allergens: user.allergens,
        strict_allergy_mode: Boolean(user.strict_allergy_mode),
        city: user.default_city,
        excluded_restaurant_ids: [],
      }, { query: a.query });
    },
  },
  {
    name: "simulate_meal_scenario",
    description: "Run a read-only counterfactual What-If meal simulation without modifying the cart.",
    inputSchema: {
      type: "object",
      required: ["budget_inr"],
      properties: {
        budget_inr: { type: "integer", minimum: 50, maximum: 50000 },
        people_count: { type: "integer", minimum: 1, maximum: 12 },
        cuisine_or_query: { type: "string" },
        high_protein: { type: "boolean" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      budget_inr: z.number().int().min(50).max(50000),
      people_count: z.number().int().min(1).max(12).optional(),
      cuisine_or_query: z.string().optional(),
      high_protein: z.boolean().optional(),
    }),
    execute: (user, args) =>
      simulateWhatIfScenario(user, args as { budget_inr: number; people_count?: number; cuisine_or_query?: string; high_protein?: boolean }),
  },
  {
    name: "evaluate_meal_candidates",
    description: "Run the bounded Cognitive Executive (Attention + Context + Memory + 9-agent GenieCouncil + GenieReflect + GenieTrust).",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string" },
        budget_inr: { type: "integer", minimum: 50, maximum: 50000 },
      },
      additionalProperties: false,
    },
    schema: z.object({ query: z.string().min(1), budget_inr: z.number().int().optional() }),
    execute: (user, args) => {
      const a = args as { query: string; budget_inr?: number };
      return runCognitiveExecutive({
        request_id: `mcp_${crypto.randomUUID().slice(0, 8)}`,
        user,
        query: a.query,
        budget_inr: a.budget_inr,
        deadline_ms: 15_000,
        max_tool_calls: 6,
        max_retries: 2,
        max_cost_usd: 0.05,
      });
    },
  },
  {
    name: "view_pantry",
    description: "List user's pantry items, expiring ingredients, and safe matching recipes.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: async (user) => ({
      items: await listPantryItems(user.id),
      recommendations: await recommendPantryRecipes(user),
    }),
  },
  {
    name: "manage_pantry_item",
    description: "Add or update a pantry ingredient for the authenticated user.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string" },
        expires_at: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      name: z.string().min(1),
      quantity: z.number().optional(),
      unit: z.string().optional(),
      expires_at: z.string().optional(),
    }),
    execute: (user, args) => upsertPantryItem(user.id, args as { name: string }),
  },
  {
    name: "generate_meal_plan",
    description: "Generate a daily or 7-day meal plan respecting diet, allergen, and daily budget constraints.",
    inputSchema: {
      type: "object",
      properties: {
        plan_type: { type: "string", enum: ["DAILY", "WEEKLY"] },
        daily_budget_inr: { type: "integer", minimum: 100, maximum: 10000 },
        people_count: { type: "integer", minimum: 1, maximum: 8 },
      },
      additionalProperties: false,
    },
    schema: z.object({
      plan_type: z.enum(["DAILY", "WEEKLY"]).default("DAILY"),
      daily_budget_inr: z.number().int().min(100).max(10000).default(500),
      people_count: z.number().int().min(1).max(8).optional(),
    }),
    execute: (user, args) =>
      generateMealPlan(user, args as { plan_type: "DAILY" | "WEEKLY"; daily_budget_inr: number }),
  },
  {
    name: "discover_new_foods",
    description: "Discover diverse safe dishes using MMR curiosity reranking.",
    inputSchema: {
      type: "object",
      properties: { curiosity: { type: "number", minimum: 0, maximum: 1 } },
      additionalProperties: false,
    },
    schema: z.object({ curiosity: z.number().min(0).max(1).optional() }),
    execute: (user, args) => discoverNovelFoods(user, args as { curiosity?: number }),
  },
  {
    name: "suggest_recovery_options",
    description: "Generate safe recovery options when a restaurant closes, dish is unavailable, or confirmation expires.",
    inputSchema: {
      type: "object",
      required: ["event_type", "entity_id"],
      properties: {
        event_type: { type: "string", enum: ["RESTAURANT_CLOSED", "DISH_UNAVAILABLE", "CONFIRMATION_EXPIRED", "PAYMENT_UNKNOWN"] },
        entity_id: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      event_type: z.enum(["RESTAURANT_CLOSED", "DISH_UNAVAILABLE", "CONFIRMATION_EXPIRED", "PAYMENT_UNKNOWN"]),
      entity_id: z.string().min(1),
    }),
    execute: (user, args) =>
      handleRecoveryEvent(user, args as { event_type: "RESTAURANT_CLOSED" | "DISH_UNAVAILABLE"; entity_id: string }),
  },
  {
    name: "get_merchant_demand_insights",
    description: "Retrieve privacy-preserving merchant demand & search-gap insights (MERCHANT/ADMIN only).",
    inputSchema: {
      type: "object",
      required: ["restaurant_id"],
      properties: { restaurant_id: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ restaurant_id: z.string().min(1) }),
    execute: async (user, args) => {
      const a = args as { restaurant_id: string };
      if (!canManageRestaurant(user, a.restaurant_id)) {
        throw new Error("FORBIDDEN: Merchant or Admin authorization required.");
      }
      return getMerchantIntelligence(a.restaurant_id);
    },
  },
];
