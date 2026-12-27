import crypto from "node:crypto";
import { compileMealRequest, type CompiledMealPlan, type CompilationResult } from "./meal-compiler";
import type { UserProfile } from "../types";

export interface ReverseMerchantOffer {
  offer_id: string;
  request_id: string;
  version: number;
  simulated_merchant: true;
  restaurant_id: string;
  restaurant_name: string;
  area: string;
  city: string;
  rating: number;
  eta_mins: number;
  plan: CompiledMealPlan;
  expires_at: string;
  tag: "BEST_VALUE" | "FASTEST" | "TOP_RATED" | "ALTERNATIVE";
  proposal_note: string;
}

export interface ReverseMarketplaceResponse {
  request_id: string;
  simulated: true;
  created_at: string;
  expires_at: string;
  compilation: CompilationResult;
  offers: ReverseMerchantOffer[];
  disclaimer: string;
}

/**
 * GenieReverse — Reverse Food Marketplace.
 * Publishes structured customer requirements and returns clearly-labeled
 * simulated competing offers generated from live seeded catalog records.
 */
export async function generateReverseOffers(
  user: UserProfile,
  rawPrompt: string,
  overrides?: Partial<{ budget_inr: number; people: number; city: string; max_eta_mins: number }>
): Promise<ReverseMarketplaceResponse> {
  const compilation = await compileMealRequest(user, rawPrompt, overrides);
  const requestId = `req_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();

  const cheapest = compilation.plans[0];
  const fastest = [...compilation.plans].sort((a, b) => a.eta_mins - b.eta_mins)[0];
  const topRated = [...compilation.plans].sort((a, b) => b.rating - a.rating)[0];

  const offers: ReverseMerchantOffer[] = compilation.plans.map((plan) => {
    const tag: ReverseMerchantOffer["tag"] =
      cheapest && plan.restaurant_id === cheapest.restaurant_id
        ? "BEST_VALUE"
        : fastest && plan.restaurant_id === fastest.restaurant_id
          ? "FASTEST"
          : topRated && plan.restaurant_id === topRated.restaurant_id
            ? "TOP_RATED"
            : "ALTERNATIVE";

    return {
      offer_id: `off_${crypto.randomUUID().slice(0, 8)}`,
      request_id: requestId,
      version: 1,
      simulated_merchant: true,
      restaurant_id: plan.restaurant_id,
      restaurant_name: plan.restaurant_name,
      area: plan.area,
      city: plan.city,
      rating: plan.rating,
      eta_mins: plan.eta_mins,
      plan,
      expires_at: expiresAt,
      tag,
      proposal_note:
        tag === "BEST_VALUE"
          ? `Lowest complete payable ₹${plan.true_cost.total_inr} incl. delivery & GST.`
          : tag === "FASTEST"
            ? `Fastest delivery estimate (${plan.eta_mins} mins) within budget.`
            : tag === "TOP_RATED"
              ? `Highest rated match (${plan.rating.toFixed(1)} ★) passing all checks.`
              : `Verified alternative matching all hard constraints.`,
    };
  });

  return {
    request_id: requestId,
    simulated: true,
    created_at: now.toISOString(),
    expires_at: expiresAt,
    compilation,
    offers,
    disclaimer:
      "Simulated merchant offers computed from live seeded catalog menus & server-side pricing. No external restaurant commitment is implied.",
  };
}

