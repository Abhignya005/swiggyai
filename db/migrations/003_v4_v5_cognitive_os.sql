-- ============================================================
-- Twiggy Genie 4.0–5.0 — Additive Cognitive Food OS Migration
-- Compatible with PostgreSQL 15+/18+ (Neon) & SQLite (node:sqlite)
-- Never drops or modifies existing V1/V2/V3 rows.
-- ============================================================

-- 1. Global Cognitive Workspace & Event Bus (Durable Outbox)
CREATE TABLE IF NOT EXISTS cognitive_workspaces (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  active_goal_id TEXT,
  mode TEXT NOT NULL DEFAULT 'FAST_PATH',
  state_json TEXT NOT NULL DEFAULT '{}',
  budget_json TEXT NOT NULL DEFAULT '{}',
  outcome_json TEXT NOT NULL DEFAULT '{}',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_ws_user ON cognitive_workspaces(user_id, created_at);

CREATE TABLE IF NOT EXISTS cognitive_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_goal_id TEXT,
  title TEXT NOT NULL,
  goal_type TEXT NOT NULL DEFAULT 'IMMEDIATE',
  priority INTEGER NOT NULL DEFAULT 50,
  constraints_json TEXT NOT NULL DEFAULT '{}',
  preferences_json TEXT NOT NULL DEFAULT '{}',
  missing_info_json TEXT NOT NULL DEFAULT '[]',
  success_criteria TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','COMPLETED','CANCELLED','EXPIRED')),
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_goals_user ON cognitive_goals(user_id, status);

CREATE TABLE IF NOT EXISTS cognitive_tasks (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES cognitive_goals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  capability TEXT NOT NULL,
  depends_on_json TEXT NOT NULL DEFAULT '[]',
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','READY','RUNNING','COMPLETED','FAILED','CANCELLED')),
  requires_approval INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 2,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cog_tasks_goal ON cognitive_tasks(goal_id);

CREATE TABLE IF NOT EXISTS cognitive_event_outbox (
  id TEXT PRIMARY KEY,
  correlation_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PENDING','PUBLISHED','PROCESSED','DEAD_LETTER')),
  dedup_key TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  processed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_cog_outbox_user ON cognitive_event_outbox(user_id, event_type, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cog_outbox_dedup ON cognitive_event_outbox(user_id, dedup_key);

-- 2. Selective Attention Snapshots
CREATE TABLE IF NOT EXISTS attention_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  tokens_before INTEGER NOT NULL DEFAULT 0,
  tokens_after INTEGER NOT NULL DEFAULT 0,
  selected_json TEXT NOT NULL DEFAULT '[]',
  dropped_count INTEGER NOT NULL DEFAULT 0,
  conflicts_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

-- 3. GenieDream Consolidation & Conflicts
CREATE TABLE IF NOT EXISTS memory_consolidation_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_memory_ids_json TEXT NOT NULL DEFAULT '[]',
  pattern_type TEXT NOT NULL,
  derived_summary TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 0.5,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVERTED','REJECTED')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mem_cons_user ON memory_consolidation_records(user_id, created_at);

CREATE TABLE IF NOT EXISTS memory_conflicts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_a_id TEXT NOT NULL,
  memory_b_id TEXT NOT NULL,
  description TEXT NOT NULL,
  resolution TEXT NOT NULL DEFAULT 'OPEN',
  created_at TEXT NOT NULL
);

-- 4. GenieCuriosity: Knowledge Gaps & Questions
CREATE TABLE IF NOT EXISTS preference_questions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dimension TEXT NOT NULL,
  question_text TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  info_gain_score REAL NOT NULL DEFAULT 0.5,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ANSWERED','SKIPPED','DISMISSED')),
  answer_value TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pref_q_user ON preference_questions(user_id, status);

-- 5. GenieCausal: Hypotheses
CREATE TABLE IF NOT EXISTS causal_hypotheses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  observation TEXT NOT NULL,
  candidate_causes_json TEXT NOT NULL DEFAULT '[]',
  confounders_json TEXT NOT NULL DEFAULT '[]',
  evidence_level TEXT NOT NULL DEFAULT 'CORRELATION_ONLY',
  confirmed_cause TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_causal_user ON causal_hypotheses(user_id, created_at);

-- 6. GenieGraph: Temporal Food Knowledge Graph
CREATE TABLE IF NOT EXISTS graph_entities (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  entity_type TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  label TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_graph_ent_user ON graph_entities(user_id, entity_type);

CREATE TABLE IF NOT EXISTS graph_relationships (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  from_entity_id TEXT NOT NULL REFERENCES graph_entities(id) ON DELETE CASCADE,
  to_entity_id TEXT NOT NULL REFERENCES graph_entities(id) ON DELETE CASCADE,
  rel_type TEXT NOT NULL,
  weight REAL NOT NULL DEFAULT 1.0,
  source TEXT NOT NULL DEFAULT 'system',
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED',
  valid_from TEXT NOT NULL,
  valid_to TEXT,
  evidence_ref TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_graph_rel_from ON graph_relationships(from_entity_id, rel_type);
CREATE INDEX IF NOT EXISTS idx_graph_rel_user ON graph_relationships(user_id, rel_type);

-- 7. GenieSwarm: Agent Executions & Metacognition
CREATE TABLE IF NOT EXISTS agent_execution_records (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL,
  capabilities_json TEXT NOT NULL DEFAULT '[]',
  proposal_json TEXT NOT NULL DEFAULT '{}',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OK',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agent_exec_req ON agent_execution_records(request_id);

CREATE TABLE IF NOT EXISTS metacognitive_verifications (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision TEXT NOT NULL,
  checks_json TEXT NOT NULL DEFAULT '[]',
  uncertainty_note TEXT,
  created_at TEXT NOT NULL
);

-- 8. GenieTwin: Long-Term Decision Digital Twin
CREATE TABLE IF NOT EXISTS digital_twin_scenarios (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assumptions_json TEXT NOT NULL DEFAULT '{}',
  historical_baseline_inr REAL NOT NULL DEFAULT 0,
  projected_monthly_order_inr REAL NOT NULL DEFAULT 0,
  projected_monthly_cook_inr REAL NOT NULL DEFAULT 0,
  delta_inr REAL NOT NULL DEFAULT 0,
  uncertainty_band_json TEXT NOT NULL DEFAULT '{}',
  recommendations_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dt_user ON digital_twin_scenarios(user_id, created_at);

-- 9. GenieEvolution: Controlled Ranking Policy Versions
CREATE TABLE IF NOT EXISTS ranking_policy_versions (
  id TEXT PRIMARY KEY,
  version_label TEXT NOT NULL UNIQUE,
  weights_json TEXT NOT NULL DEFAULT '{}',
  eval_metrics_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'CANDIDATE' CHECK (status IN ('ACTIVE','CANDIDATE','ARCHIVED','ROLLED_BACK')),
  approved_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 10. V5 Lifestyle: Student, Household, Events, Cooking, Passport, Label Scanner
CREATE TABLE IF NOT EXISTS student_budget_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_budget_inr INTEGER NOT NULL,
  days_remaining INTEGER NOT NULL,
  daily_allowance_inr INTEGER NOT NULL,
  mess_meals_per_day INTEGER NOT NULL DEFAULT 0,
  entries_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  monthly_budget_inr INTEGER NOT NULL DEFAULT 8000,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS household_members (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'ADULT' CHECK (role IN ('OWNER','ADULT','DEPENDENT')),
  display_name TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  UNIQUE (household_id, user_id)
);

CREATE TABLE IF NOT EXISTS household_pantry_items (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'unit',
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS food_events (
  id TEXT PRIMARY KEY,
  organizer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'CELEBRATION',
  event_date TEXT NOT NULL,
  guest_count INTEGER NOT NULL,
  total_budget_inr INTEGER NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  menu_proposals_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'PLANNING',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_guests (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES food_events(id) ON DELETE CASCADE,
  user_id TEXT,
  display_name TEXT NOT NULL,
  rsvp TEXT NOT NULL DEFAULT 'YES',
  diet_preference TEXT NOT NULL DEFAULT 'ANY',
  allergens_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cooking_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL,
  recipe_name TEXT NOT NULL,
  servings INTEGER NOT NULL DEFAULT 2,
  current_step INTEGER NOT NULL DEFAULT 0,
  total_steps INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS culinary_experiences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cuisine TEXT NOT NULL,
  dish_name TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 4,
  experienced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cul_exp_user ON culinary_experiences(user_id, experienced_at);

CREATE TABLE IF NOT EXISTS scanned_food_labels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  ingredients_json TEXT NOT NULL DEFAULT '[]',
  allergen_statements_json TEXT NOT NULL DEFAULT '[]',
  nutrition_json TEXT NOT NULL DEFAULT '{}',
  serving_size TEXT NOT NULL DEFAULT 'unknown',
  uncertainty_note TEXT NOT NULL,
  security_flagged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 11. GenieFoodShare: Pilot Surplus Food Redistribution
CREATE TABLE IF NOT EXISTS redistribution_organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS surplus_food_listings (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  quantity_meals INTEGER NOT NULL,
  reserved_meals INTEGER NOT NULL DEFAULT 0,
  prepared_at TEXT NOT NULL,
  collect_before TEXT NOT NULL,
  storage_note TEXT NOT NULL DEFAULT 'Keep refrigerated until pickup',
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','RESERVED','HANDED_OVER','EXPIRED','CANCELLED')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS surplus_reservations (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES surplus_food_listings(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES redistribution_organizations(id) ON DELETE CASCADE,
  reserved_by_user_id TEXT NOT NULL,
  quantity_meals INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED','HANDED_OVER','CANCELLED')),
  handover_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 12. GenieImmune: Integrity Hash Chain, Anomalies & Offline Sync
CREATE TABLE IF NOT EXISTS integrity_verification_records (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  record_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  chain_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_integrity_scope ON integrity_verification_records(scope, created_at);

CREATE TABLE IF NOT EXISTS anomaly_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  category TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'MEDIUM',
  score REAL NOT NULL DEFAULT 0.5,
  detail TEXT NOT NULL,
  reviewed INTEGER NOT NULL DEFAULT 0,
  false_positive INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offline_sync_operations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'APPLIED',
  conflict_note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, op_key)
);
