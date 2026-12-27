import { z } from "zod";
import {
  CommerceError,
  addToCart,
  cancelOrder,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "../commerce/kernel";
import type { UserProfile } from "../types";
import { MCP_V3_COGNITIVE_TOOLS } from "../cognitive/mcp-tools";
import { MCP_V4_V5_TOOLS } from "../cognitive/v4-tools";
import { MCP_V6_TOOLS } from "../v6/mcp-tools";
import { MCP_V2_TOOLS } from "./v2-tools";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  schema: z.ZodTypeAny;
  execute: (
    user: UserProfile,
    args: unknown,
    surface?: "mcp" | "rest" | "chat"
  ) => Promise<unknown>;
}

const searchRestaurantsSchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  diet: z.enum(["ANY", "VEG", "PURE_VEG", "JAIN", "VEGAN"]).optional(),
  max_price_tier: z.number().int().min(1).max(4).optional(),
  max_avg_cost_inr: z.number().int().min(100).max(10000).optional(),
  min_rating: z.number().min(0).max(5).optional(),
  open_only: z.boolean().optional(),
  max_eta_mins: z.number().int().min(5).max(180).optional(),
  query: z.string().optional(),
  limit: z.number().int().min(1).max(120).optional(),
  weather_condition: z.enum(["CLEAR", "LIGHT_RAIN", "HEAVY_RAIN", "STORM"]).optional(),
});

const getMenuSchema = z.object({
  restaurant_id: z.string().min(1),
  include_blocked: z.boolean().optional(),
  category: z.string().optional(),
  query: z.string().optional(),
  max_price_inr: z.number().int().min(1).max(20000).optional(),
});

const addToCartSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  replace_cart: z.boolean().optional().default(false),
});

const viewCartSchema = z.object({});

const previewOrderSchema = z.object({});

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1),
  confirm_high_value: z.boolean().optional().default(false),
  step_up_ack: z.string().optional(),
  idempotency_key: z.string().min(1).max(128).optional(),
});

const trackOrderSchema = z.object({
  order_id: z.string().min(1),
});

const cancelOrderSchema = z.object({
  order_id: z.string().min(1),
  reason: z.string().max(200).optional(),
});

/**
 * Exact 8 typed MCP tools required by the Twiggy Genie PRD contract.
 */
export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "search_restaurants",
    description:
      "Search and filter restaurants by city, cuisine, diet, price tier, rating, open status, and max ETA. Returns sanitized metadata and weather-adjusted ETA breakdowns.",
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", description: "City name (e.g., Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai)" },
        cuisine: { type: "string", description: "Cuisine filter (e.g., North Indian, Jain, Biryani, Thai, South Indian)" },
        diet: { type: "string", enum: ["ANY", "VEG", "PURE_VEG", "JAIN", "VEGAN"], description: "Dietary compatibility filter" },
        max_price_tier: { type: "integer", minimum: 1, maximum: 4, description: "Max price tier (1=budget, 4=premium)" },
        max_avg_cost_inr: { type: "integer", description: "Max average cost for two in INR" },
        min_rating: { type: "number", minimum: 0, maximum: 5, description: "Minimum restaurant rating" },
        open_only: { type: "boolean", description: "Return only open restaurants" },
        max_eta_mins: { type: "integer", description: "Maximum delivery ETA in minutes" },
        query: { type: "string", description: "Free-text search across name, area, and cuisine" },
        limit: { type: "integer", minimum: 1, maximum: 120, description: "Maximum restaurants to return (default 20)" },
        weather_condition: { type: "string", enum: ["CLEAR", "LIGHT_RAIN", "HEAVY_RAIN", "STORM"] },
      },
      additionalProperties: false,
    },
    schema: searchRestaurantsSchema,
    execute: (user, args, surface = "mcp") =>
      searchRestaurants(user, args as z.infer<typeof searchRestaurantsSchema>, surface),
  },
  {
    name: "get_menu",
    description:
      "Get a restaurant's sanitized menu with normalized tags and deterministic per-user guardrail status (ALLOWED | BLOCKED) plus policy block reasons.",
    inputSchema: {
      type: "object",
      required: ["restaurant_id"],
      properties: {
        restaurant_id: { type: "string", description: "Restaurant ID (e.g., rest_001)" },
        include_blocked: { type: "boolean", description: "Include BLOCKED dishes with reasons (default true)" },
        category: { type: "string", description: "Filter by dish category" },
        query: { type: "string", description: "Search dish name or tags" },
        max_price_inr: { type: "integer", description: "Filter max dish price in INR" },
      },
      additionalProperties: false,
    },
    schema: getMenuSchema,
    execute: (user, args, surface = "mcp") =>
      getMenu(user, args as z.infer<typeof getMenuSchema>, surface),
  },
  {
    name: "add_to_cart",
    description:
      "Add a dish to the authenticated user's cart. Enforces open-restaurant guard and deterministic diet/allergen firewall in code, and invalidates any active checkout leases.",
    inputSchema: {
      type: "object",
      required: ["dish_id"],
      properties: {
        dish_id: { type: "string", description: "Dish ID (e.g., dish_0001)" },
        quantity: { type: "integer", minimum: 1, maximum: 50, description: "Quantity to add (default 1)" },
        replace_cart: { type: "boolean", description: "Set true to clear existing items when switching restaurants" },
      },
      additionalProperties: false,
    },
    schema: addToCartSchema,
    execute: (user, args, surface = "mcp") =>
      addToCart(user, args as z.infer<typeof addToCartSchema>, surface),
  },
  {
    name: "view_cart",
    description:
      "Return the authenticated user's current cart items, pricing breakdown, weather-adjusted ETA, SHA-256 cart_hash, active checkout lease, and policy warnings.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    schema: viewCartSchema,
    execute: (user, _args, surface = "mcp") => viewCart(user, surface),
  },
  {
    name: "preview_order",
    description:
      "Re-validate cart policies, compute SHA-256 cart_hash, flag requires_high_value_confirm (>₹2,000), and mint a single-use TTL-bound confirmation_id checkout lease.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    schema: previewOrderSchema,
    execute: (user, _args, surface = "mcp") => previewOrder(user, surface),
  },
  {
    name: "place_order",
    description:
      "Atomically place an order. Requires a valid, unexpired, unused confirmation_id matching the live cart_hash. Orders >₹2,000 require explicit confirm_high_value=true.",
    inputSchema: {
      type: "object",
      required: ["confirmation_id"],
      properties: {
        confirmation_id: { type: "string", description: "Single-use lease ID returned by preview_order" },
        confirm_high_value: { type: "boolean", description: "Must be true if order total exceeds ₹2,000" },
        step_up_ack: { type: "string", description: "Optional user confirmation acknowledgement phrase" },
        idempotency_key: { type: "string", description: "Optional client idempotency key preventing duplicate orders on retry" },
      },
      additionalProperties: false,
    },
    schema: placeOrderSchema,
    execute: (user, args, surface = "mcp") =>
      placeOrder(user, args as z.infer<typeof placeOrderSchema>, surface),
  },
  {
    name: "track_order",
    description:
      "Lazily advance the order lifecycle simulator (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED) and return current stage, remaining ETA, and audit events.",
    inputSchema: {
      type: "object",
      required: ["order_id"],
      properties: {
        order_id: { type: "string", description: "Order ID owned by the authenticated user" },
      },
      additionalProperties: false,
    },
    schema: trackOrderSchema,
    execute: (user, args) =>
      trackOrder(user, (args as z.infer<typeof trackOrderSchema>).order_id),
  },
  {
    name: "cancel_order",
    description:
      "Cancel an order owned by the authenticated user strictly prior to OUT_FOR_DELIVERY and append an immutable audit event.",
    inputSchema: {
      type: "object",
      required: ["order_id"],
      properties: {
        order_id: { type: "string", description: "Order ID owned by the authenticated user" },
        reason: { type: "string", description: "Optional cancellation reason" },
      },
      additionalProperties: false,
    },
    schema: cancelOrderSchema,
    execute: (user, args, surface = "mcp") => {
      const parsed = args as z.infer<typeof cancelOrderSchema>;
      return cancelOrder(user, parsed.order_id, parsed.reason, surface);
    },
  },
];

export const MCP_ALL_TOOLS: McpToolDefinition[] = [
  ...MCP_TOOLS,
  ...MCP_V2_TOOLS,
  ...MCP_V3_COGNITIVE_TOOLS,
  ...MCP_V4_V5_TOOLS,
  ...MCP_V6_TOOLS,
];

export const MCP_TOOL_MAP = new Map(MCP_ALL_TOOLS.map((t) => [t.name, t]));

export function getExposedMcpTools(): McpToolDefinition[] {
  return process.env.MCP_LEGACY_STRICT === "true" ? MCP_TOOLS : MCP_ALL_TOOLS;
}

export async function invokeMcpTool(
  user: UserProfile,
  name: string,
  rawArgs: unknown,
  surface: "mcp" | "rest" | "chat" = "mcp"
): Promise<{
  isError: boolean;
  data: unknown;
  errorCode?: string;
  errorMessage?: string;
}> {
  const tool = MCP_TOOL_MAP.get(name);
  if (!tool) {
    return {
      isError: true,
      errorCode: "UNKNOWN_TOOL",
      errorMessage: `Unknown MCP tool '${name}'. Available tools: ${MCP_TOOLS.map((t) => t.name).join(", ")}`,
      data: { error: "UNKNOWN_TOOL" },
    };
  }

  const parsed = tool.schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    return {
      isError: true,
      errorCode: "INVALID_ARGUMENTS",
      errorMessage: `Invalid arguments for ${name}: ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
        .join("; ")}`,
      data: { error: "INVALID_ARGUMENTS", issues: parsed.error.issues },
    };
  }

  try {
    const result = await tool.execute(user, parsed.data, surface);
    return { isError: false, data: result };
  } catch (err) {
    if (err instanceof CommerceError) {
      return {
        isError: true,
        errorCode: err.code,
        errorMessage: err.message,
        data: {
          error: true,
          code: err.code,
          message: err.message,
          details: err.details ?? {},
        },
      };
    }
    const msg = err instanceof Error ? err.message : "Internal tool execution error";
    return {
      isError: true,
      errorCode: "INTERNAL_ERROR",
      errorMessage: msg,
      data: { error: true, code: "INTERNAL_ERROR", message: msg },
    };
  }
}

