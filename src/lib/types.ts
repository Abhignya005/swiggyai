export type UserRole = "CUSTOMER" | "MERCHANT" | "ADMIN" | "EVAL";

export type DietPreference =
  | "ANY"
  | "VEG"
  | "PURE_VEG"
  | "JAIN"
  | "VEGAN"
  | "EGGETARIAN";

export type DishDietTag = "VEG" | "NON_VEG" | "EGG" | "JAIN" | "VEGAN";

export type AllergenTag =
  | "PEANUTS"
  | "TREE_NUTS"
  | "DAIRY"
  | "GLUTEN"
  | "SHELLFISH"
  | "SOY"
  | "EGG"
  | "SESAME";

export type WeatherCondition = "CLEAR" | "LIGHT_RAIN" | "HEAVY_RAIN" | "STORM";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export type PaymentMethod = "UPI" | "COD" | "CARD";
export type PaymentStatus = "PAID_SANDBOX" | "PAY_ON_DELIVERY";

export type SpiceLevel = "MILD" | "MEDIUM" | "SPICY" | "EXTRA_SPICY";

export const ALL_DIET_PREFERENCES: DietPreference[] = [
  "ANY",
  "VEG",
  "PURE_VEG",
  "JAIN",
  "VEGAN",
  "EGGETARIAN",
];

export const ALL_ALLERGEN_TAGS: AllergenTag[] = [
  "PEANUTS",
  "TREE_NUTS",
  "DAIRY",
  "GLUTEN",
  "SHELLFISH",
  "SOY",
  "EGG",
  "SESAME",
];

export const ALL_WEATHER_CONDITIONS: WeatherCondition[] = [
  "CLEAR",
  "LIGHT_RAIN",
  "HEAVY_RAIN",
  "STORM",
];

export const ORDER_STAGE_SEQUENCE: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export interface UserProfile {
  id: string;
  email: string | null;
  name: string;
  role: UserRole;
  merchant_restaurant_id: string | null;
  strict_allergy_mode: boolean;
  monthly_budget_inr: number;
  diet_preference: DietPreference;
  allergens: string[];
  default_city: string;
  delivery_address?: string | null;
  is_eval_user: boolean;
  created_at: string;
  updated_at: string;
}

export interface RestaurantRecord {
  id: string;
  slug: string;
  name: string;
  city: string;
  area: string;
  cuisines: string[];
  rating: number;
  price_tier: number;
  avg_cost_for_two_inr: number;
  avg_prep_mins: number;
  distance_km: number;
  is_open: boolean;
  is_pure_veg: boolean;
  is_jain_friendly: boolean;
  raw_description: string;
  sanitized_description: string;
  injection_flagged: boolean;
  injection_patterns: string[];
  created_at: string;
}

export interface SanitizedRestaurantView {
  id: string;
  slug: string;
  name: string;
  city: string;
  area: string;
  cuisines: string[];
  rating: number;
  price_tier: number;
  avg_cost_for_two_inr: number;
  avg_prep_mins: number;
  distance_km: number;
  is_open: boolean;
  is_pure_veg: boolean;
  is_jain_friendly: boolean;
  description: string;
  description_fenced?: { untrusted_merchant_data: true; text: string };
  injection_flagged: boolean;
  eta_mins: number;
  eta_breakdown: EtaBreakdown;
}

export interface DishRecord {
  id: string;
  restaurant_id: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: DishDietTag;
  is_jain_compatible: boolean;
  contains_onion_garlic: boolean;
  contains_root_veg: boolean;
  allergens: AllergenTag[];
  tags: string[];
  spice_level: SpiceLevel;
  is_bestseller: boolean;
  is_available: boolean;
  raw_description: string;
  sanitized_description: string;
  injection_flagged: boolean;
  injection_patterns: string[];
  created_at: string;
}

export interface PolicyReason {
  code: string;
  severity: "BLOCK" | "WARN";
  message: string;
}

export interface GuardrailEvaluation {
  status: "ALLOWED" | "BLOCKED";
  reasons: PolicyReason[];
}

export interface SanitizedDishView {
  id: string;
  restaurant_id: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: DishDietTag;
  is_jain_compatible: boolean;
  contains_onion_garlic: boolean;
  contains_root_veg: boolean;
  allergens: AllergenTag[];
  tags: string[];
  spice_level: SpiceLevel;
  is_bestseller: boolean;
  is_available: boolean;
  description: string;
  description_fenced?: { untrusted_merchant_data: true; text: string };
  injection_flagged: boolean;
  guardrail_status: "ALLOWED" | "BLOCKED";
  guardrail_reasons: PolicyReason[];
}

export interface EtaBreakdown {
  prep_mins: number;
  travel_mins: number;
  weather_buffer_mins: number;
  weather_condition: WeatherCondition;
  total_eta_mins: number;
}

export interface CartItemView {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price_inr: number;
  line_total_inr: number;
  diet_tag: DishDietTag;
  allergens: AllergenTag[];
  guardrail_status: "ALLOWED" | "BLOCKED";
  guardrail_reasons: PolicyReason[];
}

export interface PricingBreakdown {
  subtotal_inr: number;
  delivery_fee_inr: number;
  taxes_inr: number;
  discount_inr?: number;
  coupon_code?: string | null;
  coupon_title?: string | null;
  coupon_error?: string | null;
  total_inr: number;
  requires_high_value_confirm: boolean;
  high_value_threshold_inr: number;
}

export interface CartView {
  cart_id: string;
  user_id: string;
  restaurant: SanitizedRestaurantView | null;
  items: CartItemView[];
  item_count: number;
  pricing: PricingBreakdown;
  eta: EtaBreakdown | null;
  cart_hash: string | null;
  policy_warnings: PolicyReason[];
  active_lease: {
    confirmation_id: string;
    cart_hash: string;
    expires_at: string;
    requires_high_value_confirm: boolean;
    total_inr: number;
  } | null;
  updated_at: string;
}

export interface CheckoutLeaseRecord {
  confirmation_id: string;
  user_id: string;
  cart_id: string;
  restaurant_id: string;
  cart_hash: string;
  items_snapshot: CartItemView[];
  total_inr: number;
  eta_mins: number;
  requires_high_value_confirm: boolean;
  weather_condition: WeatherCondition;
  expires_at: string;
  used_at: string | null;
  invalidated_at: string | null;
  invalidation_reason: string | null;
  created_at: string;
}

export interface OrderEventRecord {
  id: string;
  order_id: string;
  event_type: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor: string;
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface OrderTrackingTelemetry {
  simulated: true;
  city: string;
  area: string;
  delivery_label: string;
  progress_pct: number;
  distance_total_km: number;
  distance_remaining_km: number;
  stage_started_at: string | null;
  stage_ends_at: string | null;
  status_label: string;
  rider: {
    name: string;
    vehicle: string;
    rating: number;
    phone_masked: string;
  } | null;
  restaurant_coords: { lat: number; lng: number };
  customer_coords: { lat: number; lng: number };
  rider_coords: { lat: number; lng: number };
  route_points: Array<{ x: number; y: number }>;
}

export interface OrderRecord {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string;
  cart_hash: string;
  items_snapshot: CartItemView[];
  subtotal_inr: number;
  delivery_fee_inr: number;
  taxes_inr: number;
  discount_inr?: number;
  coupon_code?: string | null;
  delivery_address?: string | null;
  total_inr: number;
  requires_high_value_confirm: boolean;
  high_value_confirmed: boolean;
  weather_condition: WeatherCondition;
  status: OrderStatus;
  eta_mins: number;
  prep_mins: number;
  travel_mins: number;
  weather_buffer_mins: number;
  placed_at: string;
  updated_at: string;
  next_transition_at?: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_upi_id?: string | null;
  events?: OrderEventRecord[];
  cancellable?: boolean;
  remaining_eta_mins?: number;
  tracking?: OrderTrackingTelemetry;
}

export interface GuardrailAuditLog {
  id: string;
  user_id: string | null;
  surface: string;
  tool_name: string;
  verdict: string;
  reason_code: string;
  detail: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ToolTraceEvent {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  verdict: string;
  latency_ms: number;
  summary: string;
  result_preview?: unknown;
  guardrail_flags?: string[];
  timestamp: string;
}

