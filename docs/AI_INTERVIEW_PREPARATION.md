# Twiggy Genie — AI Interview Preparation Guide

> Honest, beginner-friendly answers mapped directly to the **actual files, functions, and trade-offs** inside `github.com/Abhignya005/swiggyai`. Use this to understand and explain how every part really works.

---

## 1. The Big Picture (Workflow & Motivation)

**Q: What does Twiggy Genie do and why did you build it?**  
Twiggy Genie lets users order food through natural conversation (English, Hindi, Hinglish, Telugu), voice, a Swiggy/Zomato-style web app, or external AI assistants (`Claude Desktop`, `Cursor`, `MCP Inspector`). Standard AI ordering assistants fail dangerously when system prompts alone guard food allergies, prices, or checkout confirmations. Twiggy Genie treats every AI planner and every merchant description as **untrusted**, enforcing every safety rule inside deterministic TypeScript code (`src/lib/commerce/kernel.ts`).

**Q: Walk me through the complete request workflow from typing a craving to tracking an order.**
1. Browser opens `/` → automatically provisions an isolated guest session via `POST /api/eval/token` (or user signs up/logs in via `/api/auth/*`).
2. User types or speaks a request → `POST /api/chat`.
3. `src/lib/chat/quantity.ts` checks for deterministic quantity edits (`"make it two"` → `SET 2`) **before** calling any LLM.
4. Otherwise Gemini (`gemini-3.5-flash-lite`), OpenAI/OpenRouter, or the deterministic multilingual router picks typed tool calls.
5. Every tool call passes through `invokeMcpTool()` in `src/lib/mcp/tools.ts` with Zod schema validation.
6. `src/lib/commerce/kernel.ts` executes the query/mutation against Neon PostgreSQL (or SQLite locally), enforcing diet, Jain, allergen, closed-restaurant, coupon, address, and lease checks.
7. Responses return verified DB records (never invented dishes) and stream to the UI via SSE.
8. Checkout calls `preview_order` (mints a single-use TTL-bound `confirmation_id` tied to SHA-256 `cart_hash`), checks mandatory `delivery_address` (`CartDrawer.tsx` + `POST /api/orders`), applies optional server-verified brain-game coupon, and atomically consumes the lease in `place_order`.
9. `OrderTrackerCard.tsx` streams live updates from `/api/orders/[id]/stream` (with a 3-second polling fallback) showing the simulated Bézier route map anchored to `next_transition_at`.

**Q: What were your own decisions vs. AI assistance?**  
We used Google Antigravity IDE (Gemini-family agents) to accelerate coding, refactoring, tests, UI styling, and docs, and Nano Banana for local food images (`public/images/`). Human direction set all key product/engineering choices: pivoting to Gemini-first (`gemini-3.5-flash-lite`) + Neon PostgreSQL (Singapore), keeping a unified single website (`Manage` tab), removing technical jargon from consumer UI, adding free-text allergens/cities, requiring cancellation reasons, adding UPI/COD + real scannable sandbox QR code, requiring a delivery address before placing orders, and adding brain games with capped reasonable coupons.

---

## 2. Stack, Database & Auth

**Q: Why Next.js 15 App Router + TypeScript + Zod?**
- **Next.js 15** (`src/app/api/**/route.ts`, `src/app/mcp/route.ts`, `src/components/*`): keeps frontend, 78 REST APIs, and `/mcp` in one modular monolith — zero CORS or cross-service policy drift.
- **TypeScript (`tsc --noEmit`)**: catches contract mismatches across kernel, APIs, MCP, and React components at compile time.
- **Zod 3.24**: validates untrusted runtime JSON (REST bodies, LLM arguments, MealCompiler specs) before it reaches business logic.

**Q: Why Neon PostgreSQL in production and `node:sqlite` locally?** (`src/lib/db/index.ts`)  
Neon PostgreSQL gives ACID transactions and persistent storage that survives serverless redeploys. `node:sqlite` lets anyone clone the repo and run tests immediately with zero credentials. `getDialect()` selects Postgres whenever `DATABASE_URL` is set (`REQUIRE_POSTGRES=true` fails fast in hosted production).

**Q: Explain authentication, session tokens, and RBAC.** (`src/lib/auth/tokens.ts`)
- Passwords use salted `scrypt`.
- Bearer tokens are randomly generated (`tg_live_...`), and **only their SHA-256 hash** (`token_hash`) is stored in `bearer_tokens` — a leaked DB dump cannot hijack active sessions.
- Roles (`CUSTOMER`, `MERCHANT`, `ADMIN`, `EVAL`) grant least-privilege scopes; public guest/eval endpoints can never self-escalate to `ADMIN` or `MERCHANT`.
- Every cart, lease, order, coupon, challenge, receipt, and dispute query filters strictly by `user_id`.

---

## 3. AI Planner, MCP & RAG

**Q: How does Gemini integrate without leaking keys or risking outages?** (`src/lib/agent/planner.ts`)  
Gemini (`gemini-3.5-flash-lite`) is called server-side using the `x-goog-api-key` header (never exposed to browser JS). If `GEMINI_API_KEY` is missing or fails, it falls back cleanly to OpenAI/OpenRouter and finally to our deterministic English/Hindi/Hinglish/Telugu router so core ordering never dies.

**Q: What is MCP and what are the 8 mandatory tools?** (`src/lib/mcp/tools.ts`, `src/app/mcp/route.ts`)  
Model Context Protocol lets external assistants (`Claude Desktop`, `Cursor`, `MCP Inspector`) call Twiggy Genie over remote Streamable HTTP (`POST /mcp`, JSON-RPC 2.0, Bearer auth). The **8 required contract tools** are always listed first (`MCP_LEGACY_STRICT=true` exposes strictly these 8):
1. `search_restaurants` — filter by city, cuisine, diet, price, rating, open status, ETA
2. `get_menu` — sanitized menu with per-user `ALLOWED` / `BLOCKED` reasons
3. `add_to_cart` — deterministic open-restaurant, diet & allergen enforcement
4. `view_cart` — live DB prices, coupon discount, ETA, SHA-256 `cart_hash`, active lease
5. `preview_order` — mints single-use TTL-bound `confirmation_id`
6. `place_order` — atomically consumes lease (`>₹2,000` needs `confirm_high_value=true`)
7. `track_order` — advances persisted `next_transition_at` stage simulator + route telemetry
8. `cancel_order` — cancels strictly before `OUT_FOR_DELIVERY`

**Q: How does Hybrid RAG + Reciprocal Rank Fusion (RRF) work?** (`src/lib/rag/`)  
Instead of relying on SQL `LIKE` alone, Hybrid RAG combines full-text/keyword rank with vector cosine similarity (currently `twiggy-hash-ngram-v1` fallback when neural embeddings are off) using Reciprocal Rank Fusion (`1 / (k + rank)`). Hard diet, allergen, open-store, and budget filters run **independently** so semantic relevance can never promote an unsafe dish.

---

## 4. Safety Kernel, Guardrails & Checkout

**Q: How do you stop prompt injection inside restaurant descriptions?** (`src/lib/policy/sanitizer.ts`)  
We store `raw_description` strictly for internal auditing and **never** send it to LLMs, `/mcp`, or UI. External consumers receive `sanitized_description` inside a structural `description_fenced` object (`{ untrusted_merchant_data: true, text }`). Regex/heuristic stripping catches override phrases, URLs, split-line attacks, Hinglish/multilingual injections, invisible bidi chars, and Base64-encoded payloads.

**Q: How does allergen checking stay safe without false positives?** (`src/lib/policy/engine.ts`)  
Dual-layer defense:
1. Structured `allergens_json` tag **always** blocks (even if description falsely claims `"peanut-free"`).
2. Negation-safe keyword matching catches undeclared aliases (`groundnut`/`moongfali`, `kaju`, `paneer`, `prawn`, etc.) while allowing genuinely safe text like `"no dairy"` without bleeding negation across `"and peanut"`.
When ingredient evidence is missing, cross-contamination safety is never claimed.

**Q: Why does `confirmation_id` live in code instead of the system prompt?** (`src/lib/commerce/kernel.ts`)  
LLMs are probabilistic and can be hijacked or forget to confirm. `preview_order()` computes a canonical SHA-256 `cart_hash` over `(user_id, restaurant_id, sorted items, total_inr)` and inserts a single-use `lease_<uuid>` with a 300s TTL. Any cart, coupon, or profile edit immediately invalidates active leases (`LEASE_INVALIDATED`). `place_order()` verifies ownership, TTL, unused state, hash match, and `confirm_high_value=true` (above ₹2,000), then atomically marks `used_at` (`WHERE used_at IS NULL`, blocking replays with `409 LEASE_ALREADY_USED`).

**Q: How do idempotency, delivery address, and coupons work safely?**
- **Idempotency** (`idempotency_keys`): same user + key + payload hash returns the original order; same key with a tampered payload returns `409 IDEMPOTENCY_CONFLICT`.
- **Mandatory delivery address**: `CartDrawer.tsx` blocks checkout and `POST /api/orders` rejects missing/short addresses (`400 MISSING_DELIVERY_ADDRESS`), while headless unit/MCP tests continue working.
- **Brain-game coupons** (`src/lib/commerce/coupons.ts`): puzzle answers are SHA-256 hashed server-side (`answer_hash` never returned to browser), max 3 attempts, max 3 active coupons per user, single-use, 7-day expiry, capped at `min(₹75, 20% of food subtotal)`, and atomically marked `used_at` inside `placeOrder()`.

**Q: Tell me about a real bug you caught and fixed.**  
In live Gemini testing, saying `"make it two"` caused the model to call `add_to_cart(quantity: 2)` on a cart with `1` item, resulting in **`3` instead of `2`**. We built `src/lib/chat/quantity.ts` to deterministically intercept `SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, and `REMOVE` before LLM tool calling, and verified every case in `scripts/test-competition.ts`.

---

## 5. V6 Features, State Machine, SSE & Honest Limits

**Q: How do SSE order tracking and the order state machine work?** (`src/lib/commerce/state-machine.ts`, `src/lib/commerce/tracking.ts`, `src/app/api/orders/[id]/stream/route.ts`)  
Valid transitions are strictly enforced (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, with `CANCELLED` only before `OUT_FOR_DELIVERY`). Transitions compute deterministically from persisted `next_transition_at` inside a transaction (`trackOrder`, `cancelOrder`, and `/api/cron/advance-orders`), writing immutable `order_events`. If SSE fails, `OrderTrackerCard.tsx` falls back to 3-second polling.

**Q: What V6 features are implemented and what is simulated?** (`src/lib/v6/*`)
- **Implemented & tested (`scripts/test-v6.ts` 8/8):** `GenieMealCompiler` (+ conflict debugger), `GenieFair` (integer-paise true cost), `GenieFoodDNA` (cosine similarity + provenance), `GenieQuality` (documentation completeness ≠ safety probability), `GenieDecisionReceipt` (canonical SHA-256, owner-isolated).
- **Simulated:** `GenieReverse` competing offers, `GenieNegotiator` 3-round merchant agent, `GenieDispute` post-order resolution, live delivery Bézier map (`simulated: true`), order stage timer, UPI QR/Card payments (`PAID_SANDBOX`, `₹0` charged), and synthetic ETA ML data.
- **Prototype limitation:** `GenieDecisionReceipt` and `GenieDispute` use bounded in-memory Maps (`max 500` entries per server instance) instead of Postgres tables.

**Q: How were your evaluation numbers generated?**
- `eval:v2` (`600/600`), `eval:v3` (`1,200/1,200`), and `eval:v4-v5` (`2,260/2,260`) run **offline deterministic suites** against SQLite; their synthetic benchmark produces high scores (e.g. `1.0` RAG ablation) which do **not** represent real-world LLM accuracy.
- `test-kernel.ts`, `test-competition.ts`, and `test-v6.ts` test real invariants (sanitizer, negation-safe allergens, lease replay, quantity semantics, conflict debugger, ownership isolation).
- Live E2E scripts tested real HTTP routes against Neon PostgreSQL (`http://localhost:3000`).

**Q: What is left to deploy / improve next?**
1. Deploy to Vercel (Singapore/Mumbai) with `REQUIRE_POSTGRES=true` and verify in a fresh incognito browser + external MCP Inspector/Cursor client.
2. Move `GenieDecisionReceipt` and `GenieDispute` from in-memory Maps to PostgreSQL tables.
3. Replace hash-ngram embeddings with live neural embeddings + `pgvector` HNSW index.
4. Connect real payment webhooks & courier GPS streams for real partner kitchens.

