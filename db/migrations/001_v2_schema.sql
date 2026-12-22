-- ============================================================
-- Twiggy Genie 2.0 — Additive Idempotent Migration (001_v2_schema)
-- Compatible with PostgreSQL 15+/18+ (Neon/Supabase) & SQLite
-- Preserves all existing v1 data without dropping or rewriting rows.
-- ============================================================

-- Phase 1.2: Transactional Idempotency Keys
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  idem_key TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  UNIQUE (user_id, scope, idem_key)
);
CREATE INDEX IF NOT EXISTS idx_idem_lookup ON idempotency_keys(user_id, scope, idem_key);
CREATE INDEX IF NOT EXISTS idx_idem_expires ON idempotency_keys(expires_at);

-- Phase 1.3: Additional performance indexes on existing core tables
CREATE INDEX IF NOT EXISTS idx_dishes_name ON dishes(name);
CREATE INDEX IF NOT EXISTS idx_dishes_category ON dishes(category);
CREATE INDEX IF NOT EXISTS idx_dishes_rest_avail ON dishes(restaurant_id, is_available);
CREATE INDEX IF NOT EXISTS idx_restaurants_city_open ON restaurants(city, is_open);
CREATE INDEX IF NOT EXISTS idx_restaurants_rating ON restaurants(rating);
CREATE INDEX IF NOT EXISTS idx_orders_user_placed ON orders(user_id, placed_at);
CREATE INDEX IF NOT EXISTS idx_checkout_leases_lookup ON checkout_leases(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_bearer_tokens_active ON bearer_tokens(user_id, revoked_at);

-- Phase 2: Hybrid RAG Embeddings (model-agnostic dimensions stored per record)
CREATE TABLE IF NOT EXISTS embeddings (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('restaurant', 'dish')),
  source_id TEXT NOT NULL,
  content_text TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  embedding_model TEXT NOT NULL,
  embedding_dim INTEGER NOT NULL,
  embedding_version INTEGER NOT NULL DEFAULT 1,
  vector_json TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  UNIQUE (source_type, source_id, embedding_model)
);
CREATE INDEX IF NOT EXISTS idx_embeddings_source ON embeddings(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_model ON embeddings(embedding_model);
CREATE INDEX IF NOT EXISTS idx_embeddings_hash ON embeddings(content_hash);

-- Phase 4: Collaborative Group Ordering
CREATE TABLE IF NOT EXISTS order_groups (
  id TEXT PRIMARY KEY,
  invite_code TEXT NOT NULL UNIQUE,
  organizer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Bengaluru',
  total_budget_paise INTEGER NOT NULL,
  selected_restaurant_id TEXT REFERENCES restaurants(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'OPTIMIZED', 'PREVIEWED', 'ORDERED', 'CANCELLED')),
  confirmation_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_groups_invite ON order_groups(invite_code);
CREATE INDEX IF NOT EXISTS idx_groups_organizer ON order_groups(organizer_user_id);

CREATE TABLE IF NOT EXISTS group_members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES order_groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  diet_preference TEXT NOT NULL DEFAULT 'ANY',
  allergens_json TEXT NOT NULL DEFAULT '[]',
  individual_budget_paise INTEGER NOT NULL DEFAULT 0,
  preferred_cuisine TEXT,
  approved INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  UNIQUE (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);

CREATE TABLE IF NOT EXISTS group_items (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES order_groups(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_shared INTEGER NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  unit_price_paise INTEGER NOT NULL,
  added_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_group_items_group ON group_items(group_id);

-- Phase 6: Consent-Based Personalization & Memory Engine
CREATE TABLE IF NOT EXISTS user_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pref_type TEXT NOT NULL CHECK (pref_type IN ('CUISINE', 'RESTAURANT', 'SPICE', 'DISLIKE', 'BUDGET', 'MEAL_TIME', 'SETTING')),
  pref_key TEXT NOT NULL,
  pref_value TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'EXPLICIT' CHECK (source IN ('EXPLICIT', 'INFERRED')),
  confidence REAL NOT NULL DEFAULT 1.0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, pref_type, pref_key)
);
CREATE INDEX IF NOT EXISTS idx_user_prefs_user ON user_preferences(user_id);

CREATE TABLE IF NOT EXISTS dish_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback_type TEXT NOT NULL DEFAULT 'LIKE' CHECK (feedback_type IN ('LIKE', 'DISLIKE', 'ORDER', 'SKIP')),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_user ON dish_feedback(user_id, created_at);

-- Phase 7: Ingredient Knowledge Graph
CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  is_jain_safe INTEGER NOT NULL DEFAULT 1,
  is_vegan_safe INTEGER NOT NULL DEFAULT 1,
  is_root_veg INTEGER NOT NULL DEFAULT 0,
  is_onion_garlic INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED' CHECK (verification_status IN ('VERIFIED', 'ESTIMATED', 'UNKNOWN')),
  source TEXT NOT NULL DEFAULT 'twiggy_graph_v1',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingredient_aliases (
  alias TEXT PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS allergen_entities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  severity_note TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingredient_allergen_edges (
  id TEXT PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  allergen_id TEXT NOT NULL REFERENCES allergen_entities(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('CONFIRMED_PRESENT', 'POSSIBLE_PRESENT', 'CROSS_CONTAMINATION', 'CONFIRMED_ABSENT')),
  confidence REAL NOT NULL DEFAULT 1.0,
  source TEXT NOT NULL DEFAULT 'twiggy_graph_v1',
  UNIQUE (ingredient_id, allergen_id)
);

CREATE TABLE IF NOT EXISTS dish_ingredients (
  id TEXT PRIMARY KEY,
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  relation TEXT NOT NULL DEFAULT 'CONTAINS' CHECK (relation IN ('CONTAINS', 'TRACE_CROSS_CONTAM', 'EXCLUDED')),
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED' CHECK (verification_status IN ('VERIFIED', 'ESTIMATED', 'UNKNOWN')),
  source TEXT NOT NULL DEFAULT 'twiggy_graph_v1',
  UNIQUE (dish_id, ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_dish_ing_dish ON dish_ingredients(dish_id);

-- Phase 8: GenieGuard Security Events & Quarantine
CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  user_id TEXT,
  threat_category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  detection_source TEXT NOT NULL,
  tool_involved TEXT,
  enforcement_decision TEXT NOT NULL CHECK (enforcement_decision IN ('ALLOW', 'SANITIZE', 'QUARANTINE', 'BLOCK', 'RATE_LIMIT')),
  redacted_detail TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sec_events_created ON security_events(created_at);
CREATE INDEX IF NOT EXISTS idx_sec_events_cat ON security_events(threat_category, severity);

CREATE TABLE IF NOT EXISTS content_quarantine (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('restaurant', 'dish')),
  entity_id TEXT NOT NULL,
  risk_score REAL NOT NULL,
  matched_rules_json TEXT NOT NULL,
  redacted_excerpt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUARANTINED' CHECK (status IN ('QUARANTINED', 'APPROVED', 'REJECTED')),
  reviewed_by TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  UNIQUE (entity_type, entity_id)
);

-- Phase 11: Predictive Delivery Estimation (Synthetic + Versioned)
CREATE TABLE IF NOT EXISTS delivery_history (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  distance_km REAL NOT NULL,
  prep_mins INTEGER NOT NULL,
  item_count INTEGER NOT NULL,
  hour_of_day INTEGER NOT NULL,
  day_of_week INTEGER NOT NULL,
  workload_index REAL NOT NULL,
  weather_condition TEXT NOT NULL,
  actual_duration_mins REAL NOT NULL,
  data_source TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO',
  split TEXT NOT NULL CHECK (split IN ('TRAIN', 'VAL', 'TEST')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_deliv_hist_split ON delivery_history(split);

CREATE TABLE IF NOT EXISTS ml_models (
  id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL,
  version TEXT NOT NULL,
  algorithm TEXT NOT NULL,
  data_source TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  weights_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  trained_at TEXT NOT NULL
);

-- Phase 13: Nutrition Metadata
CREATE TABLE IF NOT EXISTS dish_nutrition (
  dish_id TEXT PRIMARY KEY REFERENCES dishes(id) ON DELETE CASCADE,
  serving_size_grams INTEGER,
  calories_kcal REAL,
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  fibre_g REAL,
  sodium_mg REAL,
  serving_basis TEXT NOT NULL DEFAULT '1 serving',
  source TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('VERIFIED_COMPOSITION', 'ESTIMATED_SYNTHETIC', 'UNKNOWN')),
  updated_at TEXT NOT NULL
);

-- Phase 15: Proactive Opt-In Notifications
CREATE TABLE IF NOT EXISTS notification_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('RESTAURANT_REOPEN', 'DISH_AVAILABLE', 'PRICE_CHANGE', 'BUDGET_THRESHOLD', 'MEAL_REMINDER', 'ORDER_STATUS')),
  target_id TEXT,
  channel TEXT NOT NULL DEFAULT 'IN_APP',
  enabled INTEGER NOT NULL DEFAULT 1,
  cooldown_minutes INTEGER NOT NULL DEFAULT 60,
  quiet_start_hour INTEGER NOT NULL DEFAULT 22,
  quiet_end_hour INTEGER NOT NULL DEFAULT 7,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  last_sent_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, event_type, target_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);

-- Phase 16: Payment Sandbox & Webhook Idempotency
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('mock', 'razorpay_test')),
  provider_order_id TEXT NOT NULL,
  provider_payment_id TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL CHECK (status IN ('CREATED', 'AUTHORIZED', 'PAID', 'FAILED', 'REFUNDED')),
  signature_verified INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

-- Phase 19: AI Observability & Cost Ledger
CREATE TABLE IF NOT EXISTS request_traces (
  id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  user_id TEXT,
  surface TEXT NOT NULL,
  route_or_tool TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cached_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  planner_latency_ms INTEGER NOT NULL DEFAULT 0,
  retrieval_latency_ms INTEGER NOT NULL DEFAULT 0,
  tool_latency_ms INTEGER NOT NULL DEFAULT 0,
  e2e_latency_ms INTEGER NOT NULL DEFAULT 0,
  fallback_used INTEGER NOT NULL DEFAULT 0,
  cache_hit INTEGER NOT NULL DEFAULT 0,
  security_decision TEXT NOT NULL DEFAULT 'ALLOW',
  error_category TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_req_traces_created ON request_traces(created_at);
CREATE INDEX IF NOT EXISTS idx_req_traces_user ON request_traces(user_id);

-- Phase 1.4: Postgres-backed cache/rate-limit fallback table (shared across serverless instances)
CREATE TABLE IF NOT EXISTS cache_entries (
  cache_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

