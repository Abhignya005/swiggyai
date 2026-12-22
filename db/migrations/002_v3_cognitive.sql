-- ============================================================
-- Twiggy Genie 3.0 — Additive Cognitive Schema Migration
-- Compatible with PostgreSQL 15+/18+ (Neon) & SQLite (node:sqlite)
-- Never drops or modifies existing V1/V2 rows.
-- ============================================================

-- 1. Centralized Privacy & Consent Settings
CREATE TABLE IF NOT EXISTS user_consent_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  taste_learning INTEGER NOT NULL DEFAULT 1,
  episodic_memory INTEGER NOT NULL DEFAULT 1,
  contextual_recommendations INTEGER NOT NULL DEFAULT 1,
  weather_context INTEGER NOT NULL DEFAULT 1,
  location_context INTEGER NOT NULL DEFAULT 0,
  mood_awareness INTEGER NOT NULL DEFAULT 1,
  image_retention INTEGER NOT NULL DEFAULT 0,
  pantry_history INTEGER NOT NULL DEFAULT 1,
  routine_recognition INTEGER NOT NULL DEFAULT 1,
  proactive_suggestions INTEGER NOT NULL DEFAULT 0,
  feedback_learning INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 2. Bounded Working Memory & Cognitive Sessions
CREATE TABLE IF NOT EXISTS cognitive_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_goal TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  active_constraints_json TEXT NOT NULL DEFAULT '{}',
  excluded_restaurant_ids_json TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL DEFAULT '',
  turn_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_sessions_user ON cognitive_sessions(user_id, updated_at);

-- 3. Cognitive Telemetry Events
CREATE TABLE IF NOT EXISTS cognitive_events (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module TEXT NOT NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_events_user ON cognitive_events(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_cog_events_req ON cognitive_events(request_id);

-- 4. GenieMind: Digital Taste Twin
CREATE TABLE IF NOT EXISTS user_taste_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sweetness REAL NOT NULL DEFAULT 0.45,
  spiciness REAL NOT NULL DEFAULT 0.55,
  sourness REAL NOT NULL DEFAULT 0.40,
  saltiness REAL NOT NULL DEFAULT 0.50,
  crunchiness REAL NOT NULL DEFAULT 0.50,
  creaminess REAL NOT NULL DEFAULT 0.50,
  familiarity_vs_novelty REAL NOT NULL DEFAULT 0.35,
  portion_preference TEXT NOT NULL DEFAULT 'REGULAR',
  budget_comfort_inr INTEGER NOT NULL DEFAULT 300,
  preferred_cuisines_json TEXT NOT NULL DEFAULT '[]',
  preferred_ingredients_json TEXT NOT NULL DEFAULT '[]',
  disliked_ingredients_json TEXT NOT NULL DEFAULT '[]',
  declared_json TEXT NOT NULL DEFAULT '{}',
  inferred_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL NOT NULL DEFAULT 0.3,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS taste_preference_evidence (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dimension TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  delta REAL NOT NULL,
  confidence REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_taste_ev_user ON taste_preference_evidence(user_id, created_at);

-- 5. Human-Inspired 6-Type Cognitive Memory
CREATE TABLE IF NOT EXISTS cognitive_memories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_type TEXT NOT NULL CHECK (memory_type IN ('SEMANTIC','EPISODIC','PROCEDURAL','WORKING','NEGATIVE','PROSPECTIVE')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  structured_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'user',
  confidence REAL NOT NULL DEFAULT 0.8,
  consent_scope TEXT NOT NULL DEFAULT 'episodic_memory',
  related_entity_ids_json TEXT NOT NULL DEFAULT '[]',
  embedding_json TEXT NOT NULL DEFAULT '[]',
  event_at TEXT NOT NULL,
  expires_at TEXT,
  last_accessed_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_mem_user_type ON cognitive_memories(user_id, memory_type, event_at);

-- 6. GenieLearn: Explicit Feedback & Outcomes
CREATE TABLE IF NOT EXISTS user_feedback_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dish_id TEXT,
  restaurant_id TEXT,
  taste_rating INTEGER NOT NULL,
  spice_fit TEXT NOT NULL DEFAULT 'JUST_RIGHT',
  portion_fit TEXT NOT NULL DEFAULT 'JUST_RIGHT',
  price_fit TEXT NOT NULL DEFAULT 'FAIR',
  would_reorder INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  context_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_user ON user_feedback_events(user_id, created_at);

-- 7. GenieImagine: Immutable Read-Only Counterfactual Scenarios
CREATE TABLE IF NOT EXISTS simulation_scenarios (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  base_cart_hash TEXT NOT NULL DEFAULT '',
  modifications_json TEXT NOT NULL DEFAULT '{}',
  constraints_json TEXT NOT NULL DEFAULT '{}',
  candidates_json TEXT NOT NULL DEFAULT '[]',
  trade_offs_json TEXT NOT NULL DEFAULT '[]',
  feasible INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sim_user ON simulation_scenarios(user_id, created_at);

-- 8. GenieCouncil + GenieReflect + GenieTrust Decisions
CREATE TABLE IF NOT EXISTS council_decisions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trace_id TEXT NOT NULL,
  query TEXT NOT NULL,
  selected_dish_id TEXT,
  proposals_json TEXT NOT NULL DEFAULT '[]',
  verification_json TEXT NOT NULL DEFAULT '{}',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_council_user ON council_decisions(user_id, created_at);

-- 9. GeniePredict: Detected Routines & Prospective Triggers
CREATE TABLE IF NOT EXISTS user_routines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  routine_type TEXT NOT NULL,
  label TEXT NOT NULL,
  day_of_week TEXT NOT NULL DEFAULT 'ANY',
  meal_slot TEXT NOT NULL DEFAULT 'DINNER',
  typical_budget_inr INTEGER NOT NULL DEFAULT 250,
  preferred_query TEXT NOT NULL DEFAULT '',
  evidence_count INTEGER NOT NULL DEFAULT 1,
  confidence REAL NOT NULL DEFAULT 0.5,
  active INTEGER NOT NULL DEFAULT 1,
  next_trigger_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_routines_user ON user_routines(user_id, active);

-- 10. GeniePantry & Recipe Knowledge Base
CREATE TABLE IF NOT EXISTS pantry_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  canonical_ingredient_id TEXT,
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'unit',
  storage_location TEXT NOT NULL DEFAULT 'PANTRY',
  purchased_at TEXT,
  expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'AVAILABLE',
  source TEXT NOT NULL DEFAULT 'MANUAL',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pantry_user ON pantry_items(user_id, status);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  diet_tag TEXT NOT NULL,
  prep_mins INTEGER NOT NULL DEFAULT 25,
  servings INTEGER NOT NULL DEFAULT 2,
  instructions_json TEXT NOT NULL DEFAULT '[]',
  dietary_meta_json TEXT NOT NULL DEFAULT '{}',
  allergens_json TEXT NOT NULL DEFAULT '[]',
  source_license TEXT NOT NULL DEFAULT 'Twiggy Genie Original Curated Recipe (CC0)',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL,
  canonical_ingredient_id TEXT,
  quantity_text TEXT NOT NULL,
  is_optional INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_recipe_ing_recipe ON recipe_ingredients(recipe_id);

-- 11. GenieLife: Daily & Weekly Meal Plans
CREATE TABLE IF NOT EXISTS meal_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('DAILY','WEEKLY')),
  title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  days_count INTEGER NOT NULL DEFAULT 1,
  daily_budget_inr INTEGER NOT NULL DEFAULT 500,
  people_count INTEGER NOT NULL DEFAULT 1,
  entries_json TEXT NOT NULL DEFAULT '[]',
  total_estimated_inr INTEGER NOT NULL DEFAULT 0,
  shopping_list_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_meal_plans_user ON meal_plans(user_id, created_at);

-- 12. GenieDebate: Group Negotiation Sessions
CREATE TABLE IF NOT EXISTS negotiation_sessions (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES order_groups(id) ON DELETE CASCADE,
  objective TEXT NOT NULL DEFAULT 'BALANCE_SATISFACTION_AND_COST',
  proposals_json TEXT NOT NULL DEFAULT '[]',
  votes_json TEXT NOT NULL DEFAULT '[]',
  fairness_metrics_json TEXT NOT NULL DEFAULT '{}',
  approved_proposal_id TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_neg_group ON negotiation_sessions(group_id);

-- 13. GenieRescue: Event-Driven Recovery Log
CREATE TABLE IF NOT EXISTS recovery_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'MEDIUM',
  auto_recovered INTEGER NOT NULL DEFAULT 0,
  action_taken TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recovery_user ON recovery_events(user_id, created_at);

-- 14. GenieWorld: Privacy-Preserving Merchant Aggregates
CREATE TABLE IF NOT EXISTS merchant_demand_aggregates (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  city TEXT NOT NULL,
  window_label TEXT NOT NULL,
  metric_type TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  cohort_count INTEGER NOT NULL,
  avg_value REAL NOT NULL,
  suppressed_small_cohort INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_merch_agg_rest ON merchant_demand_aggregates(restaurant_id, metric_type);

