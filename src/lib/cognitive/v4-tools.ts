import { z } from "zod";
import { runMemoryConsolidation } from "./consolidation";
import { getNextPreferenceQuestion, respondToPreferenceQuestion } from "./curiosity/active";
import { simulateDigitalTwin } from "./digital-twin";
import { extractDeepGoal, createPersistentGoal, listUserGoals } from "./goals";
import { searchTemporalGraphRag } from "./graph";
import { createStudentBudgetPlan } from "../lifestyle/student";
import { createFoodEvent } from "../lifestyle/events";
import { createHousehold } from "../lifestyle/household";
import { getCulinaryPassport } from "../lifestyle/passport";
import { startOrGetCookingSession, advanceCookingStep } from "../lifestyle/cooking";
import { analyzeAndSaveFoodLabel } from "../lifestyle/label-scanner";
import { listSurplusFoodListings } from "../lifestyle/food-share";
import { buildDisruptionPlan } from "../lifestyle/disruption";
import type { McpToolDefinition } from "../mcp/tools";

export const MCP_V4_V5_TOOLS: McpToolDefinition[] = [
  {
    name: "create_user_goal",
    description: "Extract and persist a structured food goal (immediate, scheduled, event, student budget, cooking).",
    inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" } }, additionalProperties: false },
    schema: z.object({ query: z.string().min(1) }),
    execute: (user, args) => {
      const a = args as { query: string };
      return createPersistentGoal(user.id, extractDeepGoal(a.query));
    },
  },
  {
    name: "get_active_goals",
    description: "List the authenticated user's active persistent food goals.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => listUserGoals(user.id, "ACTIVE"),
  },
  {
    name: "consolidate_user_memories",
    description: "Run GenieDream memory consolidation to discover soft recurring patterns and detect contradictions.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => runMemoryConsolidation(user.id),
  },
  {
    name: "identify_knowledge_gaps",
    description: "Return the highest-value optional preference question for the authenticated user.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => getNextPreferenceQuestion(user.id),
  },
  {
    name: "answer_preference_question",
    description: "Answer, skip, or dismiss an active-learning preference question.",
    inputSchema: {
      type: "object",
      required: ["question_id", "action"],
      properties: {
        question_id: { type: "string" },
        action: { type: "string", enum: ["ANSWER", "SKIP", "DISMISS"] },
        answer_value: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      question_id: z.string(),
      action: z.enum(["ANSWER", "SKIP", "DISMISS"]),
      answer_value: z.string().optional(),
    }),
    execute: (user, args) => {
      const a = args as { question_id: string; action: "ANSWER" | "SKIP" | "DISMISS"; answer_value?: string };
      return respondToPreferenceQuestion(user.id, a.question_id, a.action, a.answer_value);
    },
  },
  {
    name: "search_food_knowledge_graph",
    description: "Run user-isolated Temporal GraphRAG over preferred dishes, past experiences, and untried restaurants.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: { query: { type: "string" }, exclude_tried_restaurants: { type: "boolean" } },
      additionalProperties: false,
    },
    schema: z.object({ query: z.string().min(1), exclude_tried_restaurants: z.boolean().optional() }),
    execute: (user, args) =>
      searchTemporalGraphRag(user, args as { query: string; exclude_tried_restaurants?: boolean }),
  },
  {
    name: "create_food_budget_simulation",
    description: "Simulate monthly ordering vs home-cooking expenses in the read-only Food Decision Digital Twin.",
    inputSchema: {
      type: "object",
      required: ["household_size", "orders_per_week", "avg_order_inr", "home_cook_meal_inr", "monthly_budget_inr"],
      properties: {
        household_size: { type: "integer" },
        orders_per_week: { type: "number" },
        avg_order_inr: { type: "number" },
        home_cook_meal_inr: { type: "number" },
        monthly_budget_inr: { type: "number" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      household_size: z.number().int().min(1).max(12),
      orders_per_week: z.number().min(0).max(28),
      avg_order_inr: z.number().min(50).max(5000),
      home_cook_meal_inr: z.number().min(20).max(2000),
      monthly_budget_inr: z.number().min(500).max(100000),
    }),
    execute: (user, args) => simulateDigitalTwin(user.id, args as Parameters<typeof simulateDigitalTwin>[1]),
  },
  {
    name: "create_student_food_plan",
    description: "Generate an editable student/hostel budget plan from remaining budget and days.",
    inputSchema: {
      type: "object",
      required: ["total_budget_inr", "days_remaining"],
      properties: {
        total_budget_inr: { type: "integer" },
        days_remaining: { type: "integer" },
        mess_meals_per_day: { type: "integer" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      total_budget_inr: z.number().int().min(100),
      days_remaining: z.number().int().min(1).max(31),
      mess_meals_per_day: z.number().int().min(0).max(3).optional(),
    }),
    execute: (user, args) => createStudentBudgetPlan(user, args as { total_budget_inr: number; days_remaining: number; mess_meals_per_day?: number }),
  },
  {
    name: "create_food_event",
    description: "Plan a group event (birthday, hackathon, office meal) with private guest dietary safety.",
    inputSchema: {
      type: "object",
      required: ["name", "event_date", "guest_count", "total_budget_inr"],
      properties: {
        name: { type: "string" },
        event_date: { type: "string" },
        guest_count: { type: "integer" },
        total_budget_inr: { type: "integer" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      name: z.string().min(1),
      event_date: z.string().min(1),
      guest_count: z.number().int().min(2).max(200),
      total_budget_inr: z.number().int().min(300),
    }),
    execute: (user, args) => createFoodEvent(user, args as { name: string; event_date: string; guest_count: number; total_budget_inr: number }),
  },
  {
    name: "create_household",
    description: "Create a persistent household workspace with private member restrictions and shared pantry.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: { name: { type: "string" }, monthly_budget_inr: { type: "integer" } },
      additionalProperties: false,
    },
    schema: z.object({ name: z.string().min(1), monthly_budget_inr: z.number().int().optional() }),
    execute: (user, args) => {
      const a = args as { name: string; monthly_budget_inr?: number };
      return createHousehold(user.id, user.name, a.name, a.monthly_budget_inr);
    },
  },
  {
    name: "get_cooking_recipe",
    description: "Start or resume a guided cooking session with structured steps and timers.",
    inputSchema: {
      type: "object",
      properties: { recipe_id: { type: "string" }, servings: { type: "integer" } },
      additionalProperties: false,
    },
    schema: z.object({ recipe_id: z.string().optional(), servings: z.number().int().optional() }),
    execute: (user, args) => {
      const a = args as { recipe_id?: string; servings?: number };
      return startOrGetCookingSession(user.id, a.recipe_id || "rec_paneer_capsicum_bowl", a.servings);
    },
  },
  {
    name: "advance_cooking_step",
    description: "Move forward or backward in an active guided cooking session.",
    inputSchema: {
      type: "object",
      required: ["session_id"],
      properties: { session_id: { type: "string" }, direction: { type: "string", enum: ["NEXT", "PREV"] } },
      additionalProperties: false,
    },
    schema: z.object({ session_id: z.string(), direction: z.enum(["NEXT", "PREV"]).optional() }),
    execute: (user, args) => {
      const a = args as { session_id: string; direction?: "NEXT" | "PREV" };
      return advanceCookingStep(user.id, a.session_id, a.direction || "NEXT");
    },
  },
  {
    name: "analyze_food_label",
    description: "Scan packaged-food ingredient label text safely (untrusted OCR screened, never certifies allergen-free).",
    inputSchema: {
      type: "object",
      required: ["product_name", "label_text"],
      properties: { product_name: { type: "string" }, label_text: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ product_name: z.string().min(1), label_text: z.string().min(1) }),
    execute: (user, args) => analyzeAndSaveFoodLabel(user.id, args as { product_name: string; label_text: string }),
  },
  {
    name: "get_culinary_passport",
    description: "View explored cuisines, milestones, and logged culinary experiences.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: (user) => getCulinaryPassport(user.id),
  },
  {
    name: "list_surplus_food",
    description: "List available surplus food batches in the FoodShare pilot.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    schema: z.object({}),
    execute: () => listSurplusFoodListings("AVAILABLE"),
  },
  {
    name: "get_disruption_plan",
    description: "Generate disruption-aware meal alternatives (heavy rain, power outage, closed kitchen) without auto-ordering.",
    inputSchema: {
      type: "object",
      required: ["type"],
      properties: { type: { type: "string", enum: ["HEAVY_RAIN", "RESTAURANT_CLOSED", "POWER_OUTAGE", "LIMITED_EQUIPMENT", "NETWORK_FAILURE"] } },
      additionalProperties: false,
    },
    schema: z.object({ type: z.enum(["HEAVY_RAIN", "RESTAURANT_CLOSED", "POWER_OUTAGE", "LIMITED_EQUIPMENT", "NETWORK_FAILURE"]) }),
    execute: (user, args) => buildDisruptionPlan(user, (args as { type: "HEAVY_RAIN" }).type),
  },
];
