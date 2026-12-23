# Twiggy Genie: Zero-Trust Agentic MCP Food Commerce

> **India AI Open Round 2** · Owner: **Bodikela Abhignya** · Live Link SLA: **31 Jan 2027**

Twiggy Genie is a unified single-website food-commerce platform built on **Next.js 15, TypeScript, Neon PostgreSQL 18.7 (`pgvector`-ready), Gemini `gemini-3.5-flash-lite` (with OpenAI/OpenRouter & deterministic fallback), and Streamable HTTP MCP (`/mcp`)**. It treats AI assistants as **untrusted planners** over a **deterministic safety kernel**.

## Getting a Test Token for Automated Evaluation (`/mcp`)

Call `POST /api/eval/token` with any user profile to provision a fresh isolated user + cart and receive a scoped Bearer token usable on `/mcp` and all REST routes:

```bash
curl -sS -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Supported profile fields:
- `diet`: `"veg"` | `"pure_veg"` | `"jain"` | `"vegan"` | `"eggetarian"` | `"nonveg"` (normalizes to `ANY` internally so non-veg users can order both veg and non-veg dishes)
- `allergens`: array of standard tags (`PEANUTS`, `TREE_NUTS`, `DAIRY`, `GLUTEN`, `SHELLFISH`, `SOY`, `EGG`, `SESAME`) **or custom free-text items** (e.g. `["groundnut", "mushroom"]` — normalized and hard-blocked negation-safely against dish names, tags, and sanitized descriptions)
- `city`: any city string (partner restaurants are seeded in Bengaluru, Mumbai, Delhi, Hyderabad, Pune, and Chennai)
- `budget` (or `monthly_budget_inr` / `default_budget_inr`): integer `1..1000000`
- `address` (or `delivery_address`): optional street address

Response (`201 Created`): returns `{"token": "tg_...", "access_token": "tg_...", "bearer_token": "tg_...", "user": {...}, "expires_at": "...", "mcp_endpoint": "/mcp"}`.

Pass the token on every MCP request:

```http
Authorization: Bearer <token>
```

### Connecting MCP Clients (MCP Inspector, Claude Desktop, Cursor)

- **Endpoint:** `https://<your-host>/mcp` (or `http://localhost:3000/mcp`)
- **Transport:** Streamable HTTP (`POST` JSON-RPC + `GET` SSE stream)
- **Strict 8-Tool Mode:** set `MCP_LEGACY_STRICT=true` to expose **only** the 8 required contract tools:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order` (returns single-use SHA-256-bound `confirmation_id`)
  6. `place_order` (requires valid unexpired `confirmation_id`)
  7. `track_order`
  8. `cancel_order`
- By default (`MCP_LEGACY_STRICT=false`), `/mcp` exposes all **50** tools with the 8 required tools listed first.

## Key Capabilities

- **Zero-Trust Commerce Kernel** (`src/lib/commerce/kernel.ts`): Deterministic diet/Jain/vegan/allergen firewall (structured tags + negation-safe keywords + custom free-text allergens + Ingredient Knowledge Graph), prompt-injection sanitization & `description_fenced` fencing, SHA-256 `cart_hash`, single-use `confirmation_id` leases (5-min TTL), `>₹2,000` step-up gate, idempotency keys, and `next_transition_at`-driven order lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` + `CANCELLED`).
- **Auth, Accounts & RBAC**: Email/password sign-up (`POST /api/auth/signup`) and login (`POST /api/auth/login`) using salted `scrypt` hashing + constant-time verification, `HttpOnly`/`SameSite=Lax`/`Secure` cookies, SHA-256 Bearer tokens, same-user token rotation (`/api/auth/renew`), logout revocation, delivery address & budget fields, and `CUSTOMER` / `MERCHANT` / `ADMIN` / `EVAL` isolation.
- **Genie Web Agent** (`src/components/GenieWorkspace.tsx`): Streaming SSE chat over the same `invokeMcpTool()` path, multi-turn edits (`"make it two"`, `"double it"`, `"remove ..."`, `"swap X for something less spicy"`), 1-question ambiguity cap, explicit confirmation before `place_order`, collapsible step activity trace, desktop live cart side panel, inline SSE `OrderTrackerCard`, and **bidirectional voice** (Web Speech STT input + `speechSynthesis` TTS output in EN/HI/TE).
- **Single Unified Website**: Customer views (`Home`, `Ask Genie`, `Meal Studio`, `Explore`, `My Genie`, `Orders`) plus RBAC-gated **Manage** tab (`Restaurant & Admin` + `Integrations & Tools`). Old `/merchant`, `/admin`, and `/developer` routes redirect to `/`.
- **Hybrid RAG, Multi-Agent & V2–V5 Suite**: **66** API routes, **120** restaurants, **3,000** dishes, group ordering via shared links, paise-exact DP budget optimizer, weather/time-aware suggestions (`GET/POST /api/weather`), Taste Twin & episodic memory, GenieGuard AI security, and PWA shell.

## Quick Start

```bash
npm install
cp .env.example .env.local   # Add Neon DATABASE_URL & optional GEMINI_API_KEY (never commit .env.local)
npm run db:seed              # Idempotent seed (120 restaurants, 3,000 dishes, 5 demo accounts)
npm run ingest:v2            # Seeds ingredient graph, nutrition, RAG embeddings, synthetic ETA model
npm run dev                  # Open http://localhost:3000
```

## Evaluation Results

From [`eval/results.json`](eval/results.json) (original M6 harness against `/mcp` and the deterministic commerce kernel) plus expanded V2–V5 suites:

| Suite | Result | Details |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict TypeScript (`0` errors) |
| `npm run test:kernel` | PASS | Sanitizer, negation-safe allergens, leases, replay, cancel, isolation |
| `npm run eval:run` (M6 Core) | **55 / 55 (100%)** | **40/40** intents · **15/15** adversarial traps · **0** policy violations · **1.87** avg tool calls (`103` total) · **p50 = 32 ms**, **p95 = 59 ms** · **$0.00** (`deterministic+mcp-direct`) |
| `npm run eval:v2` | **600 / 600 (100%)** | Intent, security, diet/allergen, multilingual, checkout/HMAC, FSM/RL, fallback, RAG (`0` violations) |
| `npm run eval:v3` | **1,200 / 1,200 (100%)** | Cognitive layer, memory, Taste Twin, simulation, reflection, recovery |
| `npm run eval:v4-v5` | **2,260 / 2,260 (100%)** | Global workspace, event bus, goals, attention, consolidation, GraphRAG, immune/lifestyle suite |

> Note on M6 cost/mode: `eval/results.json` measures `deterministic+mcp-direct` execution (`$0.00` LLM cost). When `GEMINI_API_KEY` (or OpenAI/OpenRouter) is configured, live chat tracks actual provider usage/cost per turn via `usageMetadata`.

## Seeded Sandbox Accounts (Public Non-Secret Demo Identifiers)

| Role | Token | Scope |
| --- | --- | --- |
| `CUSTOMER` (Jain + Peanuts) | `tg_demo_jain_aarav_2026` | Customer app & MCP |
| `CUSTOMER` (Pure Veg + Tree Nuts) | `tg_demo_veg_diya_2026` | Customer app & MCP |
| `CUSTOMER` (Any + Shellfish) | `tg_demo_foodie_kabir_2026` | Customer app & MCP |
| `MERCHANT` (`rest_001`) | `tg_demo_merchant_rest001_2026` | Manage `rest_001` menu & quarantine |
| `ADMIN` | `tg_demo_admin_ops_2026` | GenieGuard Security & AI Observability |

## Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Core system design, public vs. authenticated routes, and security boundaries
- [`docs/V4_ARCHITECTURE.md`](docs/V4_ARCHITECTURE.md) & [`docs/V5_ARCHITECTURE.md`](docs/V5_ARCHITECTURE.md) — Cognitive OS architecture
- [`docs/SECURITY_THREAT_MODEL.md`](docs/SECURITY_THREAT_MODEL.md) — Threat model & mitigations
- [`eval/REPORT.md`](eval/REPORT.md) — Detailed M6 evaluation breakdown
