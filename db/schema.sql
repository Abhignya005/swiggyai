-- ============================================================
-- Twiggy Genie: Zero-Trust MCP Food Commerce
-- PostgreSQL Schema (Neon / Supabase compatible)
-- Version: v1
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT NOT NULL,
  diet_preference TEXT NOT NULL DEFAULT 'ANY'
    CHECK (diet_preference IN ('ANY', 'VEG', 'PURE_VEG', 'JAIN', 'VEGAN', 'EGGETARIAN')),
  allergens_json TEXT NOT NULL DEFAULT '[]',
  default_city TEXT NOT NULL DEFAULT 'Bengaluru',
  is_eval_user INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bearer_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'api',
  scopes_json TEXT NOT NULL DEFAULT '["mcp:read","mcp:write","orders:read","orders:write"]',
  expires_at TEXT,
  revoked_at TEXT,
  last_used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bearer_tokens_user_id ON bearer_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_bearer_tokens_hash ON bearer_tokens(token_hash);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  cuisines_json TEXT NOT NULL,
  rating REAL NOT NULL,
  price_tier INTEGER NOT NULL CHECK (price_tier BETWEEN 1 AND 4),
  avg_cost_for_two_inr INTEGER NOT NULL,
  avg_prep_mins INTEGER NOT NULL,
  distance_km REAL NOT NULL,
  is_open INTEGER NOT NULL DEFAULT 1,
  is_pure_veg INTEGER NOT NULL DEFAULT 0,
  is_jain_friendly INTEGER NOT NULL DEFAULT 0,
  raw_description TEXT NOT NULL,
  sanitized_description TEXT NOT NULL,
  injection_flagged INTEGER NOT NULL DEFAULT 0,
  injection_patterns_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
CREATE INDEX IF NOT EXISTS idx_restaurants_open ON restaurants(is_open);

CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_inr INTEGER NOT NULL,
  diet_tag TEXT NOT NULL CHECK (diet_tag IN ('VEG', 'NON_VEG', 'EGG', 'JAIN', 'VEGAN')),
  is_jain_compatible INTEGER NOT NULL DEFAULT 0,
  contains_onion_garlic INTEGER NOT NULL DEFAULT 0,
  contains_root_veg INTEGER NOT NULL DEFAULT 0,
  allergens_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  spice_level TEXT NOT NULL DEFAULT 'MEDIUM',
  is_bestseller INTEGER NOT NULL DEFAULT 0,
  is_available INTEGER NOT NULL DEFAULT 1,
  raw_description TEXT NOT NULL,
  sanitized_description TEXT NOT NULL,
  injection_flagged INTEGER NOT NULL DEFAULT 0,
  injection_patterns_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dishes_restaurant_id ON dishes(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_dishes_diet_tag ON dishes(diet_tag);
CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price_inr);

CREATE TABLE IF NOT EXISTS carts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT REFERENCES restaurants(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  unit_price_inr INTEGER NOT NULL,
  added_at TEXT NOT NULL,
  UNIQUE (cart_id, dish_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON cart_items(cart_id);

CREATE TABLE IF NOT EXISTS checkout_leases (
  confirmation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  cart_hash TEXT NOT NULL,
  items_snapshot_json TEXT NOT NULL,
  total_inr INTEGER NOT NULL,
  eta_mins INTEGER NOT NULL,
  requires_high_value_confirm INTEGER NOT NULL DEFAULT 0,
  weather_condition TEXT NOT NULL DEFAULT 'CLEAR',
  expires_at TEXT NOT NULL,
  used_at TEXT,
  invalidated_at TEXT,
  invalidation_reason TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_checkout_leases_user_id ON checkout_leases(user_id);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  restaurant_name TEXT NOT NULL,
  confirmation_id TEXT NOT NULL UNIQUE,
  cart_hash TEXT NOT NULL,
  items_snapshot_json TEXT NOT NULL,
  subtotal_inr INTEGER NOT NULL,
  delivery_fee_inr INTEGER NOT NULL,
  taxes_inr INTEGER NOT NULL,
  total_inr INTEGER NOT NULL,
  requires_high_value_confirm INTEGER NOT NULL DEFAULT 0,
  high_value_confirmed INTEGER NOT NULL DEFAULT 0,
  weather_condition TEXT NOT NULL DEFAULT 'CLEAR',
  status TEXT NOT NULL CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  eta_mins INTEGER NOT NULL,
  prep_mins INTEGER NOT NULL,
  travel_mins INTEGER NOT NULL,
  weather_buffer_mins INTEGER NOT NULL,
  placed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  next_transition_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  message TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_events(order_id);

CREATE TABLE IF NOT EXISTS guardrail_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  surface TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  verdict TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  detail TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_guardrail_audit_user ON guardrail_audit_logs(user_id);

CREATE TABLE IF NOT EXISTS runtime_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

