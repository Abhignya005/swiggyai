import { calculatePricing } from "../policy/engine";
import type { WeatherCondition } from "../types";

export interface TrueCostBreakdown {
  restaurant_id: string;
  restaurant_name: string;
  area: string;
  city: string;
  rating: number;
  eta_mins: number;
  is_open: boolean;
  items: Array<{ dish_id: string; name: string; quantity: number; unit_price_inr: number; line_total_inr: number }>;
  subtotal_paise: number;
  delivery_fee_paise: number;
  taxes_paise: number;
  discount_paise: number;
  packaging_paise: number;
  total_paise: number;
  subtotal_inr: number;
  delivery_fee_inr: number;
  taxes_inr: number;
  total_inr: number;
  cost_per_serving_inr: number;
  within_budget: boolean | null;
  remaining_budget_inr: number | null;
  hidden_fee_delta_inr: number;
  snapshot_at: string;
  notes: string[];
}

/**
 * GenieFair — Authoritative integer-paise complete payable price engine.
 * Reuses server-side `calculatePricing()` so no fees or discounts are ever invented.
 */
export function computeTrueCost(input: {
  restaurant_id: string;
  restaurant_name: string;
  area: string;
  city: string;
  rating: number;
  eta_mins: number;
  is_open: boolean;
  items: Array<{ dish_id: string; name: string; quantity: number; unit_price_inr: number }>;
  servings: number;
  budget_inr?: number;
  weather?: WeatherCondition;
}): TrueCostBreakdown {
  const weather = input.weather ?? "CLEAR";
  const pricing = calculatePricing(
    input.items.map((i) => ({ quantity: i.quantity, unit_price_inr: i.unit_price_inr })),
    weather
  );
  const subtotal_paise = Math.round(pricing.subtotal_inr * 100);
  const delivery_fee_paise = Math.round(pricing.delivery_fee_inr * 100);
  const taxes_paise = Math.round(pricing.taxes_inr * 100);
  const total_paise = Math.round(pricing.total_inr * 100);
  const servings = Math.max(1, Math.floor(input.servings));

  const notes: string[] = [];
  if (pricing.delivery_fee_inr === 0) {
    notes.push("Free delivery threshold reached");
  } else {
    notes.push(`Delivery fee ₹${pricing.delivery_fee_inr} included`);
  }
  notes.push(`5% GST (₹${pricing.taxes_inr}) included`);
  if (weather !== "CLEAR") {
    notes.push(`Weather condition (${weather}) factored into fee`);
  }
  notes.push("Zero invented packaging or platform surcharges");

  return {
    restaurant_id: input.restaurant_id,
    restaurant_name: input.restaurant_name,
    area: input.area,
    city: input.city,
    rating: input.rating,
    eta_mins: input.eta_mins,
    is_open: input.is_open,
    items: input.items.map((i) => ({
      ...i,
      line_total_inr: i.quantity * i.unit_price_inr,
    })),
    subtotal_paise,
    delivery_fee_paise,
    taxes_paise,
    discount_paise: 0,
    packaging_paise: 0,
    total_paise,
    subtotal_inr: pricing.subtotal_inr,
    delivery_fee_inr: pricing.delivery_fee_inr,
    taxes_inr: pricing.taxes_inr,
    total_inr: pricing.total_inr,
    cost_per_serving_inr: Number((pricing.total_inr / servings).toFixed(2)),
    within_budget:
      input.budget_inr !== undefined ? pricing.total_inr <= input.budget_inr : null,
    remaining_budget_inr:
      input.budget_inr !== undefined ? input.budget_inr - pricing.total_inr : null,
    hidden_fee_delta_inr: pricing.total_inr - pricing.subtotal_inr,
    snapshot_at: new Date().toISOString(),
    notes,
  };
}

export function rankByTrueCost(offers: TrueCostBreakdown[]): TrueCostBreakdown[] {
  return [...offers].sort(
    (a, b) => a.total_paise - b.total_paise || a.eta_mins - b.eta_mins || b.rating - a.rating
  );
}

