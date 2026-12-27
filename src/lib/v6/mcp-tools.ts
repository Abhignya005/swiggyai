import { z } from "zod";
import type { McpToolDefinition } from "../mcp/tools";
import { compileMealRequest } from "./meal-compiler";
import { generateReverseOffers } from "./reverse-marketplace";
import { runBoundedNegotiation } from "./negotiator";
import { findSimilarByFoodDna } from "./food-dna";
import { createDecisionReceipt, getDecisionReceiptForUser } from "./decision-receipt";
import { createOrderDispute, listDisputesForOrder } from "./disputes";
import { trackOrder } from "../commerce/kernel";

export const MCP_V6_TOOLS: McpToolDefinition[] = [
  {
    name: "compile_meal_requirements",
    description:
      "GenieMealCompiler: converts natural-language meal requirements into typed hard/soft constraints, verified meal combinations, true payable cost, and constraint-conflict explanations.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string" },
        budget_inr: { type: "integer" },
        people: { type: "integer" },
        city: { type: "string" },
        max_eta_mins: { type: "integer" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      prompt: z.string().min(3).max(500),
      budget_inr: z.number().int().min(50).max(50000).optional(),
      people: z.number().int().min(1).max(25).optional(),
      city: z.string().max(60).optional(),
      max_eta_mins: z.number().int().min(10).max(180).optional(),
    }),
    execute: async (user, args) => {
      const a = args as { prompt: string; budget_inr?: number; people?: number; city?: string; max_eta_mins?: number };
      const compilation = await compileMealRequest(user, a.prompt, a);
      const receipt = createDecisionReceipt({
        user_id: user.id,
        decision_type: "COMPILATION",
        compilation,
        selected_plan: compilation.plans[0] ?? null,
      });
      return { compilation, receipt };
    },
  },
  {
    name: "create_meal_request",
    description:
      "GenieReverse: publish customer meal requirements and retrieve clearly labeled simulated competing merchant offers built from live catalog data.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string" },
        budget_inr: { type: "integer" },
        people: { type: "integer" },
        city: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      prompt: z.string().min(3).max(500),
      budget_inr: z.number().int().min(50).max(50000).optional(),
      people: z.number().int().min(1).max(25).optional(),
      city: z.string().max(60).optional(),
    }),
    execute: (user, args) => {
      const a = args as { prompt: string; budget_inr?: number; people?: number; city?: string };
      return generateReverseOffers(user, a.prompt, a);
    },
  },
  {
    name: "start_merchant_negotiation",
    description:
      "GenieNegotiator: runs a bounded 3-round simulated AI-to-AI negotiation across Customer, Merchant (Simulated), Verification, and Executive agents. Never invents discounts or places orders.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string" },
        budget_inr: { type: "integer" },
        people: { type: "integer" },
        city: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      prompt: z.string().min(3).max(500),
      budget_inr: z.number().int().min(50).max(50000).optional(),
      people: z.number().int().min(1).max(25).optional(),
      city: z.string().max(60).optional(),
    }),
    execute: (user, args) => {
      const a = args as { prompt: string; budget_inr?: number; people?: number; city?: string };
      return runBoundedNegotiation(user, a.prompt, a);
    },
  },
  {
    name: "find_similar_food",
    description:
      "GenieFoodDNA: finds diet-safe dishes similar in taste fingerprint (with provenance) to a reference dish, optionally less spicy or cheaper.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string" },
        less_spicy: { type: "boolean" },
        cheaper: { type: "boolean" },
        limit: { type: "integer", minimum: 1, maximum: 8 },
      },
      additionalProperties: false,
    },
    schema: z.object({
      query: z.string().min(2).max(160),
      less_spicy: z.boolean().optional(),
      cheaper: z.boolean().optional(),
      limit: z.number().int().min(1).max(8).optional(),
    }),
    execute: (user, args) =>
      findSimilarByFoodDna(user, args as { query: string; less_spicy?: boolean; cheaper?: boolean; limit?: number }),
  },
  {
    name: "get_decision_receipt",
    description:
      "GenieDecisionReceipt: retrieves an ownership-verified, SHA-256-hashed AI decision receipt.",
    inputSchema: {
      type: "object",
      required: ["receipt_id"],
      properties: { receipt_id: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ receipt_id: z.string().min(1) }),
    execute: async (user, args) => {
      const rcpt = getDecisionReceiptForUser((args as { receipt_id: string }).receipt_id, user.id);
      if (!rcpt) return { error: "RECEIPT_NOT_FOUND" };
      return rcpt;
    },
  },
  {
    name: "create_order_dispute",
    description:
      "GenieDispute: files a simulated post-order issue report for an order owned by the authenticated user.",
    inputSchema: {
      type: "object",
      required: ["order_id", "category", "description"],
      properties: {
        order_id: { type: "string" },
        category: {
          type: "string",
          enum: ["MISSING_ITEM", "WRONG_ITEM", "DAMAGED_PACKAGING", "DELAYED_ORDER", "CHARGE_ISSUE", "QUALITY_ISSUE"],
        },
        description: { type: "string" },
      },
      additionalProperties: false,
    },
    schema: z.object({
      order_id: z.string().min(1),
      category: z.enum(["MISSING_ITEM", "WRONG_ITEM", "DAMAGED_PACKAGING", "DELAYED_ORDER", "CHARGE_ISSUE", "QUALITY_ISSUE"]),
      description: z.string().min(5).max(500),
    }),
    execute: async (user, args) => {
      const a = args as { order_id: string; category: "MISSING_ITEM" | "WRONG_ITEM" | "DAMAGED_PACKAGING" | "DELAYED_ORDER" | "CHARGE_ISSUE" | "QUALITY_ISSUE"; description: string };
      await trackOrder(user, a.order_id);
      return createOrderDispute({ order_id: a.order_id, user_id: user.id, category: a.category, description: a.description });
    },
  },
  {
    name: "get_dispute_status",
    description: "Lists simulated post-order dispute records for an order owned by the authenticated user.",
    inputSchema: {
      type: "object",
      required: ["order_id"],
      properties: { order_id: { type: "string" } },
      additionalProperties: false,
    },
    schema: z.object({ order_id: z.string().min(1) }),
    execute: async (user, args) => {
      const id = (args as { order_id: string }).order_id;
      await trackOrder(user, id);
      return { disputes: listDisputesForOrder(id, user.id) };
    },
  },
];

