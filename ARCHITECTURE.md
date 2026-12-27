# Twiggy Genie — System Architecture & Trust Boundary Blueprint

> **Modular Monolith · Zero-Trust AI · Single Deterministic Commerce Kernel**  
> **Repository:** https://github.com/Abhignya005/swiggyai  
> **Core Rule:** Treat every AI planner (Gemini, OpenAI/OpenRouter, external MCP clients) and every merchant description as **untrusted**. Enforce all diet, allergen, pricing, address, coupon, confirmation-lease, and authorization invariants strictly in deterministic TypeScript code behind both REST (`/api/*`, **78** routes) and remote Streamable HTTP MCP (`/mcp`, **57** tools; **8** mandatory contract tools first).

---

## 1. System Overview

Twiggy Genie is implemented as a **Next.js 15 App Router modular monolith** with clean internal boundaries:

1. **Presentation Layer** (`src/components/*`): Responsive Swiggy/Zomato-inspired glassmorphic UI (`HomeHero`, `GenieWorkspace`, `MealStudioHub`, `V6CommerceStudio`, `RestaurantExplorer`, `CartDrawer`, `UpiQrScanner`, `BrainGamesModal`, `OrderTrackerCard`, `LiveDeliveryMap`, `OpsAdminHub`).
2. **Transport & Auth Boundary** (`src/app/api/**`, `src/app/mcp/route.ts`, `src/lib/auth/*`): `scrypt` email/password auth, scoped SHA-256-hashed Bearer tokens, HttpOnly session cookie option, RBAC (`CUSTOMER`, `MERCHANT`, `ADMIN`, `EVAL`), and per-IP rate limiting.
3. **Cognitive & Planner Layer** (`src/lib/chat/*`, `src/lib/cognitive/*`, `src/lib/rag/*`, `src/lib/v6/*`): Gemini (`gemini-3.5-flash-lite`) → OpenAI/OpenRouter → deterministic EN/HI/Hinglish/TE fallback router, pre-LLM quantity interceptor (`SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, `REMOVE`), Hybrid RAG (FTS + cosine vector + RRF), and V6 flagship commerce (`MealCompiler`, `Fair`, `Reverse`, `Negotiator`, `DecisionReceipt`, `FoodDNA`, `Quality`, `Dispute`).
4. **Shared MCP Dispatcher** (`src/lib/mcp/tools.ts`): Zod-validated `invokeMcpTool()` single entry point used identically by internal chat and external MCP clients.
5. **Deterministic Commerce Kernel & Policy Engine** (`src/lib/commerce/kernel.ts`, `src/lib/commerce/coupons.ts`, `src/lib/commerce/state-machine.ts`, `src/lib/policy/engine.ts`, `src/lib/policy/sanitizer.ts`): Sole authority permitted to mutate carts, apply coupons, mint/consume confirmation leases, place/cancel orders, and advance order stages.
6. **Persistence Layer** (`src/lib/db/index.ts`, `db/schema.sql`, `db/migrations/*.sql`): Neon PostgreSQL 18.7 (Singapore) in hosted mode (`REQUIRE_POSTGRES=true`), with transparent `node:sqlite` fallback for zero-config local dev/tests.

---

## 2. Complete Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Untrusted Clients & External AI Agents"]
        WEB["Web / Mobile / Voice UI\n(Next.js 15 + React 19 + SSE)"]
        MCP_C["External MCP Clients\n(Claude Desktop / Cursor / Inspector)"]
    end

    subgraph Boundary["Auth, Rate Limit & Transport Boundary"]
        EVAL["POST /api/eval/token\n(Isolated User + Scoped Token)"]
        AUTH["Auth & RBAC\n(scrypt + SHA-256 Bearer + HttpOnly)"]
        REST["REST API (/api/* — 78 routes)"]
        MCP["Streamable HTTP /mcp\n(57 tools; 8 core first; STRICT=8)"]
    end

    subgraph Intelligence["Cognitive Workspace & V6 Flagship Layer"]
        QTY["Quantity Interceptor\n(SET / INC / DEC / MULT / REMOVE)"]
        PLAN["AI Planner\n(Gemini → OpenAI → Deterministic)"]
        RAG["Hybrid RAG + Ingredient KG\n(FTS + Vector + RRF)"]
        COG["Cognitive Workspace\n(Taste Twin, Memory, Goals, Council)"]
        V6["V6 Commerce Suite\n(MealCompiler, Fair, Reverse,\nNegotiator, FoodDNA, Quality, Receipt*)"]
    end

    subgraph Dispatcher["Shared Typed Tool Boundary"]
        INVOKE["invokeMcpTool() + Zod Validation"]
    end

    subgraph Core["Deterministic Commerce Kernel & GenieGuard"]
        SAN["Sanitizer & Structural Fencing\n(raw_description audit-only)"]
        POL["Policy Firewall\n(Diet, Jain, Allergens, Closed Store)"]
        COUP["Brain Games & Coupon Engine\n(SHA-256 answers, ₹75 / 20% cap)"]
        LEASE["Checkout Lease Engine\n(SHA-256 cart_hash, >₹2,000 gate,\nrequired delivery_address, idempotency)"]
        SM["Order State Machine\n(next_transition_at simulator)"]
    end

    subgraph Storage["Transactional Database (83 Tables)"]
        PG[("Neon PostgreSQL 18.7 (SG)\n[Local node:sqlite fallback]")]
    end

    WEB --> EVAL & AUTH
    MCP_C --> MCP
    AUTH --> REST & MCP
    REST --> QTY & PLAN & V6 & COUP
    QTY --> PLAN
    PLAN --> RAG & COG
    PLAN & MCP & V6 --> INVOKE
    INVOKE --> SAN & POL & LEASE & SM & COUP
    SAN & POL & LEASE & SM & COUP --> PG
    SM -->|"SSE + 3s poll fallback"| WEB
```

*\*Note: `GenieDecisionReceipt` and `GenieDispute` currently use bounded in-memory prototype maps (`max 500` entries per server instance) rather than PostgreSQL tables.*

---

## 3. Technology Responsibilities

| Technology | Why Used |
| --- | --- |
| **Next.js 15 + React 19 + TypeScript** | Unified frontend + API routes + `/mcp` in one deployable modular monolith with strict typing |
| **Zod 3.24** | Runtime schema validation on every REST route, MCP tool input, and MealCompiler spec |
| **PostgreSQL (Neon) + `pg`** | ACID transactions, serverless persistence, concurrent lease/coupon/idempotency locking |
| **`node:sqlite` (Node 24 built-in)** | Zero-config offline local development and deterministic regression tests |
| **Gemini (`gemini-3.5-flash-lite`)** | Fast, cost-effective primary tool-calling planner authenticated via `x-goog-api-key` |
| **Streamable HTTP `/mcp` (JSON-RPC 2.0)** | Standard remote MCP contract consumable by Claude Desktop, Cursor, and MCP Inspector |
| **SSE (`text/event-stream`)** | Lightweight unidirectional live chat streaming & order tracking (with 3s polling fallback) |
| **`qrcode`** | Local client-side generation of scannable `upi://pay?...` sandbox QR codes (zero external image dependency) |

---

## 4. Data Model (Verified Database Tables — 83 Total)

All tables below exist in `db/schema.sql`, `db/migrations/*.sql`, or additive runtime migrations in `src/lib/db/index.ts`. No tables are invented.

```mermaid
erDiagram
    users ||--o{ bearer_tokens : "authenticates"
    users ||--|| carts : "owns active"
    users ||--o{ checkout_leases : "mints"
    users ||--o{ orders : "places"
    users ||--o{ coupons : "earns"
    users ||--o{ brain_game_challenges : "attempts"
    users ||--o{ cognitive_memories : "stores isolated"
    users ||--o{ user_taste_profiles : "maintains"

    restaurants ||--o{ dishes : "serves 25"
    dishes ||--o{ dish_ingredients : "linked to"
    dishes ||--o| dish_nutrition : "has nutrition"
    dishes ||--o{ embeddings : "indexed by"

    carts ||--o{ cart_items : "contains"
    dishes ||--o{ cart_items : "referenced by"
    coupons |o--o{ orders : "redeemed on"
    checkout_leases ||--o| orders : "consumed 1:1"
    orders ||--o{ order_events : "immutable log"
    orders ||--o{ payments : "sandbox record"

    users {
        text id PK
        text email
        text role "CUSTOMER|MERCHANT|ADMIN|EVAL"
        text diet_preference
        text allergens_json
        text default_city
        text delivery_address
        text password_hash "salted scrypt"
    }
    bearer_tokens {
        text id PK
        text user_id FK
        text token_hash UK "SHA-256"
        text scopes_json
        text expires_at
        text revoked_at
    }
    restaurants {
        text id PK
        text city
        int is_open
        int avg_prep_mins
        real distance_km
        text raw_description "audit only"
        text sanitized_description "external safe"
        int injection_flagged
    }
    dishes {
        text id PK
        text restaurant_id FK
        int price_inr
        text diet_tag
        int is_jain_compatible
        int contains_onion_garlic
        int contains_root_veg
        text allergens_json
        text raw_description "audit only"
        text sanitized_description "external safe"
    }
    carts {
        text id PK
        text user_id UK_FK
        text restaurant_id FK
        text applied_coupon_code
    }
    cart_items {
        text id PK
        text cart_id FK
        text dish_id FK
        int quantity
        int unit_price_inr
    }
    checkout_leases {
        text confirmation_id PK
        text user_id FK
        text cart_hash "SHA-256 canonical"
        int total_inr
        int requires_high_value_confirm
        text expires_at
        text used_at
        text invalidated_at
    }
    orders {
        text id PK
        text user_id FK
        text confirmation_id UK
        text cart_hash
        int subtotal_inr
        int delivery_fee_inr
        int taxes_inr
        int discount_inr
        text coupon_code
        text delivery_address
        text payment_method "UPI|COD|CARD"
        text payment_status "PAID_SANDBOX|PAY_ON_DELIVERY"
        text status
        text next_transition_at
    }
    order_events {
        text id PK
        text order_id FK
        text from_status
        text to_status
        text actor
        text message
        text created_at
    }
    coupons {
        text code PK
        text user_id FK
        text discount_type "FLAT|PERCENT|FREE_DELIVERY"
        int max_discount_inr "<= 75 INR"
        int min_order_inr
        text expires_at
        text used_at
    }
    brain_game_challenges {
        text id PK
        text user_id FK
        text game_type
        text answer_hash "SHA-256, never leaked"
        int attempts
        text solved_at
    }
```

Additional persisted tables cover:
- **Security & Reliability:** `guardrail_audit_logs`, `idempotency_keys`, `security_events`, `content_quarantine`, `integrity_verification_records`, `request_traces`, `cache_entries`, `runtime_settings`.
- **RAG, Knowledge Graph & ML:** `ingredients`, `ingredient_aliases`, `ingredient_allergen_edges`, `allergen_entities`, `graph_entities`, `graph_relationships`, `ml_models`, `delivery_history`, `embeddings`.
- **Groups, Cognitive OS & Lifestyle:** `order_groups`, `group_members`, `group_items`, `cognitive_sessions`, `cognitive_workspaces`, `cognitive_events`, `cognitive_event_outbox`, `cognitive_goals`, `cognitive_tasks`, `attention_snapshots`, `culinary_experiences`, `dish_feedback`, `taste_preference_evidence`, `memory_conflicts`, `memory_consolidation_records`, `council_decisions`, `metacognitive_verifications`, `causal_hypotheses`, `digital_twin_scenarios`, `negotiation_sessions`, `simulation_scenarios`, `pantry_items`, `meal_plans`, `recipes`, `recipe_ingredients`, `cooking_sessions`, `households`, `household_members`, `household_pantry_items`, `food_events`, `event_guests`, `student_budget_plans`, `surplus_food_listings`, `surplus_reservations`, `redistribution_organizations`, `scanned_food_labels`, `user_consent_settings`, `user_preferences`, `user_routines`, `user_feedback_events`, `preference_questions`, `agent_execution_records`, `anomaly_events`, `recovery_events`, `ranking_policy_versions`, `merchant_demand_aggregates`, `notifications`, `notification_subscriptions`, `offline_sync_operations`, `payment_webhook_events`.

---

## 5. Request Lifecycles

1. **Natural-Language Ordering (`POST /api/chat`):**
   Auth → Load user policy & cart → Quantity Interceptor (`SET`/`INC`/`DEC`/`MULT`/`REMOVE` handled deterministically before LLM!) → Optional Gemini/OpenAI planner (or deterministic EN/HI/Hinglish/TE fallback) → `invokeMcpTool()` → `kernel.ts` → Smart Recommendation Cards built strictly from DB results → SSE streamed response.
2. **Restaurant Discovery & Hybrid RAG (`GET /api/restaurants`, `POST /api/rag/search`):**
   Sanitized DB records only (`raw_description` stripped off external APIs/MCP) + full-text/vector similarity combined with Reciprocal Rank Fusion + hard allergen/diet/open filters applied independently of semantic rank.
3. **Cart Modification & Coupons (`POST/PATCH/DELETE /api/cart`, `POST /api/cart/coupon`):**
   Validates restaurant open status + diet/Jain/allergen firewall + coupon min-order/user-ownership/expiry/cap (max ₹75 & 20% of subtotal) → recomputes SHA-256 `cart_hash` → invalidates any active checkout lease.
4. **Checkout Preview (`POST /api/checkout/preview` / `preview_order`):**
   Re-checks all items against authoritative DB prices and firewall → mints single-use `lease_<uuid>` with `expires_at` (`300s`), `cart_hash`, and `requires_high_value_confirm` (`>₹2,000`).
5. **Explicit Confirmation & Order Placement (`POST /api/orders` / `place_order`):**
   Validates idempotency key → checks `delivery_address` (`400 MISSING_DELIVERY_ADDRESS` on REST checkout when missing) → verifies lease ownership, expiry, unused status, and live SHA-256 `cart_hash` → enforces `confirm_high_value=true` above ₹2,000 → validates UPI ID / marks sandbox payment → atomically consumes lease & coupon inside DB transaction → inserts `orders` + immutable `order_events` → clears cart.
6. **Live Tracking & Cancellation (`GET /api/orders/:id/stream`, `POST /api/orders/:id/cancel`):**
   Lazy atomic stage advancement driven by persisted `next_transition_at` (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) + simulated Bézier telemetry (`simulated: true`) + 3s client polling fallback. Cancellation requires a reason and is strictly blocked once `OUT_FOR_DELIVERY`.
7. **External MCP Execution (`POST /mcp`):**
   Authenticates Bearer token → JSON-RPC 2.0 `initialize` / `tools/list` / `tools/call` → Zod-validates args → dispatches through exact same `invokeMcpTool()` and `kernel.ts`.

---

## 6. Security Architecture

- **Zero-Trust AI:** LLM outputs never execute SQL, never grant permissions, never skip checkout leases, and never override diet/allergen rules.
- **Prompt-Injection Defense:** `raw_description` is quarantined for internal audit only. External APIs and `/mcp` receive `sanitized_description` plus structural `description_fenced` envelopes (`untrusted_merchant_data: true`), catching split-line, multilingual, bidi, and Base64-encoded injections.
- **Dietary & Allergen Uncertainty:** Dual-layer check (structured tags + negation-safe keywords + Ingredient Knowledge Graph). Structured tags always override spoofed text like `"peanut-free"`. Cross-contamination uncertainty is disclosed honestly.
- **Auth, RBAC & Isolation:** `scrypt` passwords, SHA-256-hashed Bearer tokens, least-privilege scopes, and `WHERE user_id = ?` scoping across carts, leases, orders, coupons, challenges, receipts, and disputes.
- **Checkout Integrity:** Single-use confirmation leases, canonical SHA-256 `cart_hash`, transactional consumption (`changes === 1`), `idempotency_keys` payload-hash verification, high-value >₹2,000 step-up confirmation, and replay rejection (`LEASE_ALREADY_USED`).
- **Coupon Anti-Abuse:** Challenge answers are SHA-256 hashed server-side; max 3 attempts; max 3 active coupons per user; single-use; 7-day expiry; global cap `min(₹75, 20% of subtotal)`.

---

## 7. Architectural Trade-offs

| Trade-off | Selected Approach | Alternative | Reason for Selection | Benefits | Limitations | Future Improvement |
| --- | --- | --- | --- | --- | --- | --- |
| **System topology** | Modular monolith (Next.js) | Microservices | Fast hackathon iteration & single transactional boundary | Zero network hop drift, single deploy | Shared process scaling | Extract workers only if load demands |
| **Database** | Neon PostgreSQL + `node:sqlite` fallback | SQLite-only / MongoDB | ACID tx + serverless persistence + zero-config local dev | Reliable prod storage & instant dev setup | Dual SQL dialect care | Automated Postgres CI tests |
| **Guardrails** | Deterministic TS kernel | Prompt-only LLM guardrails | Allergies & checkout require strict guarantees | 0% policy drift across UI & MCP | Higher initial code surface | Formal property-based tests |
| **RAG retrieval** | Hybrid (FTS + vector + RRF) | Keyword-only SQL LIKE | Better recall on Hinglish/synonym queries | Resilient ranking + hard filter separation | Hash embeddings lack deep semantics | Switch to live neural embeddings |
| **Embeddings** | Local `twiggy-hash-ngram-v1` fallback | Paid embedding API required | Zero-cost availability through 31 Jan 2027 | Works offline with 0 quota risk | Weaker semantic recall | Optional Gemini `text-embedding-004` + `pgvector` HNSW |
| **Realtime tracking** | SSE + 3s polling fallback | WebSockets | Works cleanly on Vercel serverless HTTP | Simple auth headers & auto fallback | Unidirectional server → client | Upgrade to pub/sub WebSockets if needed |
| **Delivery GPS** | Deterministic simulated Bézier telemetry | Real courier GPS API | No real delivery fleet in competition scope | Repeatable, honest (`simulated: true`) | Not real-world location | Integrate courier webhook telemetry |
| **Payments** | Sandbox UPI QR/ID + Card + COD | Live payment gateway | Zero financial liability in demo/contest | Scannable real QR (`₹0` charged) | No real settlement | Live Razorpay webhooks w/ KYC |
| **V6 receipts/disputes** | Bounded in-memory Maps (`max 500`) | New DB migrations | Fast safe prototype without risking prod schema | Zero destructive DB changes | Lost on restart / multi-instance | Persist in Postgres tables |

---

## 8. Failure Handling

- **AI Provider Failure (Gemini/OpenAI down or quota hit):** Transparently falls back to deterministic English/Hindi/Hinglish/Telugu router so core ordering continues uninterrupted.
- **Database Initialization Error:** Non-poisoning retry promise in `src/lib/db/index.ts` clears failed init promises so transient Neon cold starts recover cleanly.
- **Expired / Invalidated / Replayed Leases:** Returns explicit HTTP `410 LEASE_EXPIRED`, `409 LEASE_INVALIDATED`, or `409 LEASE_ALREADY_USED` with clear re-preview guidance.
- **Duplicate Checkout Requests:** `idempotency_keys` returns consistent response for identical key+payload and rejects payload tampering (`409 IDEMPOTENCY_CONFLICT`).
- **Missing Delivery Address / Invalid UPI / Invalid Args:** Rejected upfront via Zod + `CommerceError` (`400`) before lease consumption.
- **Closed Restaurant / Unavailable Dish / Allergen Conflict:** Blocked inside `kernel.ts` with structured `PolicyReason` codes (`409`/`422`) and logged in `guardrail_audit_logs`.
- **SSE Disconnection:** `OrderTrackerCard` automatically falls back to 3-second polling of `GET /api/orders/[id]`.

---

## 9. Scalability & Limitations

Current architecture is built for **competition/demo traffic**, not high-throughput production scale. No formal load testing has been performed. Key constraints include single-instance in-memory rate limiting (unless Upstash Redis is configured), in-memory V6 receipt/dispute prototype stores, Neon Serverless free-tier connection/compute limits, and lazy polling-based order stage simulation.
