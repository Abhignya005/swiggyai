import type { AllergenTag, DietPreference, UserProfile, WeatherCondition } from "../../types";

export type MemoryType =
  | "SEMANTIC"
  | "EPISODIC"
  | "PROCEDURAL"
  | "WORKING"
  | "NEGATIVE"
  | "PROSPECTIVE";

export type EvidenceSourceType =
  | "VERIFIED_DB"
  | "MERCHANT_PROVIDED"
  | "USER_PROVIDED"
  | "RETRIEVED_DOCUMENT"
  | "MODEL_INTERPRETATION"
  | "MODEL_PREDICTION"
  | "SYNTHETIC_DEMO"
  | "UNKNOWN";

export interface UserConsentSettings {
  user_id: string;
  taste_learning: boolean;
  episodic_memory: boolean;
  contextual_recommendations: boolean;
  weather_context: boolean;
  location_context: boolean;
  mood_awareness: boolean;
  image_retention: boolean;
  pantry_history: boolean;
  routine_recognition: boolean;
  proactive_suggestions: boolean;
  feedback_learning: boolean;
  updated_at: string;
}

export interface ConstraintSet {
  diet_preference: DietPreference;
  allergens: AllergenTag[];
  strict_allergy_mode: boolean;
  max_budget_inr?: number;
  min_people?: number;
  city: string;
  excluded_restaurant_ids: string[];
  required_cuisines?: string[];
  spicy_hint?: boolean;
  quick_hint?: boolean;
}

export interface CognitiveGoal {
  intent:
    | "DISCOVER_FOOD"
    | "SIMULATE_WHAT_IF"
    | "PLAN_MEALS"
    | "PANTRY_RECIPE"
    | "GROUP_NEGOTIATION"
    | "MEMORY_RECALL"
    | "RECOVERY"
    | "GENERAL_ASSIST";
  summary: string;
  priority: "SAFETY_FIRST" | "INTERACTIVE" | "EXPLORATORY";
  requires_confirmation: boolean;
}

export interface CognitiveRequest {
  request_id: string;
  user: UserProfile;
  query: string;
  session_id?: string;
  explicit_mood?: string;
  meal_occasion?: string;
  participants?: number;
  budget_inr?: number;
  deadline_ms: number;
  max_tool_calls: number;
  max_retries: number;
  max_cost_usd: number;
}

export interface ContextSignal {
  key: string;
  value: string | number | boolean;
  source: string;
  timestamp: string;
  freshness: "LIVE" | "RECENT" | "STALE" | "DEFAULT";
  consent_scope: keyof Omit<UserConsentSettings, "user_id" | "updated_at"> | "CORE";
}

export interface CognitiveContext {
  request_id: string;
  user_id: string;
  time_of_day: "MORNING" | "AFTERNOON" | "EVENING" | "LATE_NIGHT";
  day_of_week: string;
  timezone: string;
  weather: WeatherCondition;
  city: string;
  cart_item_count: number;
  cart_total_inr: number;
  expressed_mood: string | null;
  meal_occasion: string | null;
  signals: ContextSignal[];
  constraints: ConstraintSet;
}

export interface MemoryRecord {
  id: string;
  user_id: string;
  memory_type: MemoryType;
  title: string;
  content: string;
  structured: Record<string, unknown>;
  source: string;
  confidence: number;
  consent_scope: string;
  related_entity_ids: string[];
  event_at: string;
  expires_at: string | null;
  last_accessed_at: string;
  version: number;
  created_at: string;
  score?: number;
}

export interface TasteProfile {
  user_id: string;
  sweetness: number;
  spiciness: number;
  sourness: number;
  saltiness: number;
  crunchiness: number;
  creaminess: number;
  familiarity_vs_novelty: number;
  portion_preference: "LIGHT" | "REGULAR" | "HEARTY";
  budget_comfort_inr: number;
  preferred_cuisines: string[];
  preferred_ingredients: string[];
  disliked_ingredients: string[];
  declared: Record<string, unknown>;
  inferred: Record<string, unknown>;
  confidence: number;
  version: number;
  updated_at: string;
}

export interface EvidenceRecord {
  id: string;
  source_id: string;
  source_type: EvidenceSourceType;
  claim: string;
  verification_status: "VERIFIED" | "UNVERIFIED" | "INCOMPLETE" | "SYNTHETIC";
  related_entity: string;
  timestamp: string;
  limitation?: string;
}

export interface AgentProposal {
  agent_name: string;
  candidate_id: string;
  objective_score: number;
  constraint_violations: string[];
  uncertainty: string | null;
  reason_codes: string[];
  evidence_ids: string[];
  alternatives?: string[];
}

export interface DecisionCandidate {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: string;
  eta_mins: number;
  total_score: number;
  taste_match: number;
  reason_codes: string[];
  evidence: EvidenceRecord[];
  excluded?: boolean;
  exclusion_reason?: string;
}

export interface VerificationResult {
  passed: boolean;
  checks: Array<{
    rule: string;
    status: "PASS" | "REVISED" | "FAIL";
    detail: string;
  }>;
  revised_candidate_ids: string[];
  blocked_candidate_ids: string[];
  latency_ms: number;
}

export interface SimulationScenario {
  id: string;
  user_id: string;
  title: string;
  base_cart_hash: string;
  modifications: Record<string, unknown>;
  constraints: Record<string, unknown>;
  candidates: Array<Record<string, unknown>>;
  trade_offs: string[];
  feasible: boolean;
  expires_at: string;
  created_at: string;
}

export interface FeedbackEvent {
  id: string;
  user_id: string;
  dish_id?: string | null;
  restaurant_id?: string | null;
  taste_rating: number;
  spice_fit: "TOO_MILD" | "JUST_RIGHT" | "TOO_SPICY";
  portion_fit: "TOO_SMALL" | "JUST_RIGHT" | "TOO_LARGE";
  price_fit: "GREAT_VALUE" | "FAIR" | "EXPENSIVE";
  would_reorder: boolean;
  notes: string;
  created_at: string;
}

export interface CognitiveResponse {
  request_id: string;
  goal: CognitiveGoal;
  context: CognitiveContext;
  memories_used: MemoryRecord[];
  candidates: DecisionCandidate[];
  council_proposals: AgentProposal[];
  verification: VerificationResult;
  reply: string;
  stages: Array<{ stage: string; detail: string; latency_ms: number }>;
  latency_ms: number;
}

