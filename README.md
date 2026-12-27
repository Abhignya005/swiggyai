# Twiggy Genie — Zero-Trust, MCP-Enabled Agentic Food Commerce Platform

> **Understand naturally. Decide intelligently. Order securely.**  
> **Repository:** https://github.com/Abhignya005/swiggyai  
> **Author / Owner:** Bodikela Abhignya  
> *(Independent educational/competition project — not affiliated with Swiggy, Zomato, or AccioJob.)*

---

## Project Overview

AI food-ordering assistants fail dangerously when system prompts alone guard food allergies, dietary rules, prices, or checkout confirmations. A single prompt injection hidden in a restaurant description—or a model confusing `"make it two"` (`SET=2`) with adding two more (`+2`)—can place an unsafe, wrong-price, or unauthorized order.

**Twiggy Genie** solves this with a **zero-trust modular monolith**: every AI planner (Gemini, OpenAI/OpenRouter, or deterministic multilingual fallback) and every merchant description is treated as **untrusted**. All reads and state mutations from both the web app and external MCP clients (`Claude Desktop`, `Cursor`, `MCP Inspector`) flow through one Zod-validated `invokeMcpTool()` boundary into a **deterministic commerce kernel** (`src/lib/commerce/kernel.ts`) backed by PostgreSQL (Neon) with a local SQLite fallback.

### Key Differentiators
- **Deterministic Zero-Trust Commerce Kernel**: Enforces `VEG`, `PURE_VEG`, `JAIN`, `VEGAN`, `EGGETARIAN`, standard and custom free-text allergens, negation-safe keywords, closed restaurants, and tri-state Ingredient Knowledge Graph checks strictly in code.
- **Deterministic Quantity Engine** (`src/lib/chat/quantity.ts`): Intercepts `SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, and `REMOVE` before LLM tool calling so `"make it two"` always sets quantity to `2`.
- **Single-Use SHA-256 Checkout Leases & Mandatory Delivery Address**: `place_order` requires a server-minted, TTL-bound `confirmation_id` tied to the canonical SHA-256 `cart_hash`, step-up confirmation above ₹2,000, and (on REST checkout) a verified delivery address (`400 MISSING_DELIVERY_ADDRESS`).
- **Twiggy Genie 6.0 Flagship Commerce** (`src/lib/v6/`): `GenieMealCompiler` (NL → Zod spec + impossible-budget conflict debugger), `GenieFair` (integer-paise true payable cost), `GenieReverse` (simulated competing offers), `GenieNegotiator` (bounded 3-round AI-to-AI protocol), `GenieDecisionReceipt` (canonical SHA-256, ownership-checked), `GenieFoodDNA`, `GenieQuality`, and `GenieDispute`.
- **Play & Save Brain Games + Server-Verified Coupons** (`src/lib/commerce/coupons.ts`): 4 playable food brain teasers unlocking capped, single-use, 7-day coupons (max ₹75 / 20% of subtotal, max 3 active per wallet).
- **Sandbox UPI QR Scanner** (`src/components/UpiQrScanner.tsx`): Renders a real scannable `upi://pay?...` QR code (`qrcode`) with copyable sandbox VPA and optional camera scanner (`₹0` real charge).

---

## Live Demo

- **Live Production URL:** **https://swiggyai.vercel.app** *(Vercel `sin1` Singapore · Neon PostgreSQL 18.7 Singapore · Deployment Protection OFF for incognito judging)*
- **Remote MCP Endpoint:** `https://swiggyai.vercel.app/mcp` *(Streamable HTTP, Bearer auth via `POST https://swiggyai.vercel.app/api/eval/token`)*
- **Verified Live Checks (`2026-12-27`, `7/7 PASS` in `12s`):** Public `GET /` (`200`, no login wall), `GET /api/health` (`db=postgres`, `120` restaurants, `3,000` dishes), `GET /api/evidence` (`mcp_total=57`, `gemini=true`), `POST /api/eval/token` (`201`), `POST /mcp` (`initialize` + `tools/list` + `tools/call`), `GET /api/games/challenge?type=math`, and `POST /api/demo/security-lab` (`8/8 PASS`).

---

## Features & Honest Status Classification

| Feature | Classification | Notes / Source |
| --- | --- | --- |
| Auth, scrypt Signup/Login, Session Renewal, RBAC | **Verified working** | `src/lib/auth/tokens.ts`, `/api/auth/*`, SHA-256 hashed Bearer tokens |
| Isolated Guest / Eval Token (`POST /api/eval/token`) | **Verified working** | Rate-limited, 3600s default TTL, supports `diet`, `allergens`, `city`, `budget`, `address` |
| 120 Restaurants & 3,000 Dishes Catalog (6 Cities) | **Verified working** | Seeded Neon PostgreSQL (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, `Chennai`) |
| Diet, Jain & Negation-Safe Allergen Firewall | **Verified working** | `src/lib/policy/engine.ts`, `src/lib/commerce/kernel.ts` |
| Prompt-Injection Sanitizer & Structural Fencing | **Verified working** | `src/lib/policy/sanitizer.ts` (8 injected restaurants, 64 injected dishes flagged) |
| Remote Streamable HTTP MCP (`/mcp`, 57 tools) | **Verified working** | `8` required tools listed first; `MCP_LEGACY_STRICT=true` strictly exposes `8` |
| Multi-Turn Chat & Deterministic Quantity Ops | **Verified working** | `src/lib/chat/quantity.ts`, Gemini → OpenAI → EN/HI/Hinglish/TE fallback |
| Smart Recommendation Cards & Decision Evidence | **Verified working** | `src/lib/chat/recommendations.ts`, 6 decision modes, `VERIFIED`/`ESTIMATED`/`UNKNOWN` |
| Single-Use Confirmation Leases & Replay Protection | **Verified working** | Canonical SHA-256 `cart_hash`, >₹2,000 step-up gate, `idempotency_keys` |
| Mandatory Delivery Address at Checkout | **Verified working** | Blocked in `CartDrawer.tsx` + `POST /api/orders` (`400 MISSING_DELIVERY_ADDRESS`) |
| Play & Save Brain Games & Capped Coupons | **Verified working** | 4 games (`scramble`, `math`, `trivia`, `memory`), server-hashed answers, atomic DB redeem |
| GenieGuard Security Lab (8 Assertions) | **Verified working** | `POST /api/demo/security-lab` (isolated session, zero admin role required) |
| GenieMealCompiler, GenieFair, GenieFoodDNA, GenieQuality | **Verified working** | `src/lib/v6/*`, tested in `scripts/test-v6.ts` (`8/8`) and live E2E |
| GenieDecisionReceipt (SHA-256, Owner-Isolated) | **Verified working** | Bounded in-memory store (max 500 entries per instance — prototype persistence) |
| Sandbox UPI QR Scanner & Card Payments | **Simulated** | Real QR encoding (`qrcode`), `PAID_SANDBOX` (`₹0` real money charged); COD = `PAY_ON_DELIVERY` |
| Live Delivery Map & Moving Rider Pin | **Simulated** | `src/lib/commerce/tracking.ts` (`simulated: true`), city-anchored Bézier route + 3s poll fallback |
| Order Lifecycle Simulator (`PLACED` → `DELIVERED`) | **Simulated** | Persisted `next_transition_at` (15s default stage timer) + `/api/cron/advance-orders` |
| GenieReverse, GenieNegotiator & GenieDispute | **Simulated** | Seeded catalog offers, 3-round simulated merchant agent, in-memory dispute store |
| Hybrid RAG Embeddings & ETA Predictor | **Simulated / Experimental** | Default `twiggy-hash-ngram-v1` fallback; synthetic ETA training data |
| Public Cloud Deployment (Vercel) | **Verified working** | Live at `https://swiggyai.vercel.app` (`sin1` Singapore, `7/7` API/MCP/security checks PASS, SSO OFF) |
| External MCP GUI Clients (`Claude Desktop`, `Cursor`, `MCP Inspector`) | **Unverified** | Protocol-level HTTP tests verified live on `https://swiggyai.vercel.app/mcp`; GUI clients not manually tested |
| Standalone V6 UIs (`Autopilot`, `RescuePlate`, `Family`, `Community`) | **Planned** | Roadmap extensions; underlying V3–V5 foundations exist in repo |

---

## Technology Stack

- **Frontend:** Next.js 15.5.31 (App Router), React 19, TypeScript 5.8, Tailwind CSS 3.4, Lucide Icons, `qrcode`
- **Backend & API:** Next.js Route Handlers (**78** REST endpoints under `src/app/api/**`), Server-Sent Events (SSE), Zod 3.24 validation
- **MCP Server:** Remote Streamable HTTP (`/mcp`, JSON-RPC 2.0, `initialize` / `tools/list` / `tools/call`, **57** registered tools, **8** core contract tools first)
- **Database:** Neon PostgreSQL 18.7 (Singapore) via `pg` (`REQUIRE_POSTGRES=true` in hosted prod), automatic `node:sqlite` fallback for zero-config local dev/tests (**83** tables across `db/schema.sql`, `db/migrations/*.sql`, and additive runtime migrations)
- **AI & RAG:** Google Gemini (`gemini-3.5-flash-lite` via `x-goog-api-key`), OpenAI/OpenRouter fallback, deterministic English/Hindi/Hinglish/Telugu router, Hybrid RAG (FTS + cosine vector + RRF)
- **Security:** `scrypt` password hashing, SHA-256 Bearer token hashing, HttpOnly session cookie option, RBAC, prompt-injection sanitizer + fencing, SHA-256 `cart_hash`, idempotency keys, per-IP rate limiting
- **Testing & QA:** `tsc --noEmit`, `tsx` deterministic suites (`test-kernel.ts`, `test-competition.ts`, `test-v6.ts`), offline evaluation harnesses (`eval:v2`, `eval:v3`, `eval:v4-v5`), live M6 harness (`eval:run`)

---

## Screenshots

No fabricated mockups are included. Local high-resolution food assets (`12` files in `public/images/`) power the live app UI. To capture submission screenshots from the running app (or post-deployment incognito session), open `http://localhost:3000` (or your Vercel URL) and screenshot:
1. Homepage (hero, quick filters, **Play & Save**, restaurant feed)
2. Ask Genie (streaming chat + Smart Recommendation Cards + `Why Genie chose this`)
3. Explore (restaurant discovery + in-menu search & diet/allergen markers)
4. Meal Studio (Dinner Challenge 6.0: MealCompiler, Negotiator log, Reverse offers, DecisionReceipt, FoodDNA)
5. Cart & Checkout (mandatory Delivery Address, applied brain-game coupon, **UPI QR Scanner**)
6. Orders (simulated live delivery map + chosen address + cancellation reason + GenieDispute)
7. Security Lab (**Experience Genie → Security Lab**, `8/8` live assertions)

---

## Local Setup

- **Prerequisites:** Node.js **>= 22** (verified on `v24.14.1`), npm **>= 10** (verified on `11.11.0`)

```bash
git clone https://github.com/Abhignya005/swiggyai.git
cd swiggyai
npm install

# Copy env template (local SQLite + deterministic planner work with zero keys!)
cp .env.example .env.local

# Seed 120 restaurants, 3,000 dishes, and 5 isolated demo accounts
npm run db:seed

# Optional: ingest V2 knowledge graph, nutrition, RAG embeddings & synthetic ETA model
npm run ingest:v2

# Development server
npm run dev

# Production build & server
npm run build
npm run start
```

Open `http://localhost:3000`.

---

## Environment Variables

Copy [`.env.example`](.env.example) to `.env.local` (never commit `.env.local`).

| Variable | Required? | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Hosted Prod | Neon/Supabase PostgreSQL connection string (empty → local SQLite fallback) |
| `REQUIRE_POSTGRES` | Hosted Prod | Set `true` in production to fail fast if `DATABASE_URL` is missing |
| `SQLITE_DB_PATH` | Optional | Local SQLite DB file path (default `./data/twiggy_genie.db`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Public deployment URL used in snippets/evals |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional | Primary tool-calling LLM (`gemini-3.5-flash-lite`); deterministic fallback works without it |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | Optional | Secondary LLM fallback (supports OpenRouter via `OPENAI_BASE_URL`) |
| `EVAL_TOKEN_TTL_SECONDS` | Optional | Scoped eval token TTL (default `3600`) |
| `EVAL_TOKEN_RATE_LIMIT_PER_MIN` | Optional | Per-IP rate limit on `POST /api/eval/token` (default `120`) |
| `ALLOW_QUERY_TOKEN_SSE` | Optional | Keep `false` (prefer `Authorization: Bearer` headers on SSE) |
| `CRON_SECRET` | Optional | Secret header for `GET/POST /api/cron/advance-orders` |
| `CHECKOUT_LEASE_TTL_SECONDS` | Optional | Single-use confirmation lease lifetime (default `300`) |
| `HIGH_VALUE_THRESHOLD_INR` | Optional | Extra step-up confirmation threshold (default `2000`) |
| `SIMULATOR_STAGE_SECONDS` | Optional | Order stage advance interval (default `15`) |
| `MCP_LEGACY_STRICT` | Optional | Set `true` to expose **only** the 8 required MCP contract tools |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Optional | Distributed rate limiting & public catalog cache |
| `RAG_EMBEDDING_PROVIDER` / `GEMINI_EMBEDDING_MODEL` | Optional | `local` (`twiggy-hash-ngram-v1`) or `gemini` |
| `PAYMENT_PROVIDER` / `RAZORPAY_*` | Optional | `mock` (default sandbox) or `razorpay_test` |
| `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` | Optional | Optional observability tracing |

*(Additional V3–V5 cognitive flags are listed with defaults in [`.env.example`](.env.example).)*

---

## Test Logins & Isolated Demo Access

1. **Zero-Friction Guest Access:** Opening `/` automatically provisions a fresh isolated guest session (`POST /api/eval/token`) with its own cart, orders, coupon wallet, and preferences.
2. **Email / Password Sign-Up:** Open **Preferences → Account** to register/log in with a persistent `scrypt`-hashed account.
3. **Seeded Least-Privilege Demo Profiles** *(returned via `/api/health` in development/demo mode)*:
   - Customer (Jain + Peanut Allergy): `aarav.jain@twiggy.demo`
   - Customer (Pure Veg + Tree Nuts): `diya.veg@twiggy.demo`
   - Customer (Open + Shellfish): `kabir.foodie@twiggy.demo`
   - *(Merchant & Admin demo accounts exist only in seeded local/sandbox fixtures; public customers cannot self-escalate roles.)*
4. **Mint an Isolated MCP Evaluation Token:**
```bash
curl -sS -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500,"address":"12 MG Road"}'
```

---

## MCP Integration

- **Endpoint:** `POST /mcp` (Streamable HTTP, JSON-RPC 2.0) · **Auth:** `Authorization: Bearer <token>`
- **Protocol Verified Live:** `initialize` (`twiggy-genie-mcp`, `2025-03-26`), `tools/list` (`57` total; `MCP_LEGACY_STRICT=true` → `8` exact), `tools/call` (`search_restaurants`).
- **8 Mandatory Contract Tools (Always Listed First):**
  `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`
- **Client Config Example** (replace placeholder locally; never commit tokens):
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<YOUR_DEPLOYED_HOST>/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN_FROM_POST_API_EVAL_TOKEN>"
      }
    }
  }
}
```
Full guide: [`docs/MCP_CONNECTION_GUIDE.md`](docs/MCP_CONNECTION_GUIDE.md).

---

## Testing & Regression Results (Executed `2026-12-27`)

| Command | Mode | Result | Duration / Notes |
| --- | --- | --- | --- |
| `npm run typecheck` | Static | **PASS** | `0` errors |
| `npm run test:kernel` | Deterministic (SQLite) | **PASS** | Sanitizer, allergens, leases, replay, cancel, isolation |
| `npx tsx scripts/test-competition.ts` | Deterministic (SQLite) | **PASS** | Quantity ops, ambiguity, card integrity, MCP 8-tool & strict mode |
| `npx tsx scripts/test-v6.ts` | Deterministic (SQLite) | **PASS** (`8/8`) | MealCompiler, conflicts, Reverse, Negotiator, Receipt, FoodDNA, Dispute, 57 tools |
| `npm run eval:v2` | Offline (SQLite) | **PASS** (`600/600`) | `2,122ms` (RAG ablation: P@5/R@5/MRR/nDCG=1.0 on synthetic benchmark) |
| `npm run eval:v3` | Offline (SQLite) | **PASS** (`1,200/1,200`) | `6,030ms` (Executive: 51ms, 0 violations) |
| `npm run eval:v4-v5` | Offline (SQLite) | **PASS** (`2,260/2,260`) | `11,051ms` |
| `npm run eval:run` (M6 Core) | Live HTTP (`localhost:3000`, Neon PG) | **PASS** (`55/55`, `0` violations) | `40/40` intents, `15/15` traps, `1.87` avg calls, `p50=1826ms`, `p95=10149ms`, `$0.00` *(note: `tools/list` strict 8-only check requires `MCP_LEGACY_STRICT=true`)* |
| `npm run build` | Production Next.js | **PASS** | Compiled in `11.4s` (**78** API routes, `/` `70.2 kB` JS) |
| Live Checkout + Brain Games E2E | Live HTTP (`localhost:3000`, Neon PG) | **PASS** (`5/5`) | `400 MISSING_DELIVERY_ADDRESS`, Math coupon `TG40`, lease invalidation, atomic redeem, live tracking label |

*Evaluation scores reflect deterministic/offline harnesses and synthetic test fixtures where noted. Live LLM accuracy, cost, and latency vary when Gemini/OpenAI keys are enabled.*

---

## AI Usage Log (Mandatory Transparency Disclosure)

- **AI Tools & Models Used:** Google Antigravity IDE agentic assistant (Gemini-family models), Nano Banana (`image-generator` subagent for local food imagery in `public/images/`), and browser QA subagent for visual verification.
- **Tasks Assisted by AI:**
  - **Architecture & Planning:** Modular monolith layout, trust boundaries, additive Postgres/SQLite schema design, V2–V6 architectural blueprints.
  - **Code Generation:** Next.js App Router pages/components, REST routes, Streamable HTTP `/mcp` server, deterministic commerce kernel, sanitizer, RAG/cognitive modules, V6 flagship suite, Brain Games & coupon engine, and UPI QR scanner component.
  - **Debugging:** Diagnosed and fixed Windows/OneDrive build locks, `INVALID_UPI_ID` ordering before lease consumption, Gemini `"make it two"` quantity bug (`SET` vs `ADD`), sanitizer negation-bleed edge cases, and Postgres batch seeding.
  - **UI Design & Assets:** Obsidian Liquid Glass / Pearl Porcelain CSS tokens, Swiggy/Zomato-style mobile feed, local food photography (`12` images).
  - **Tests & Docs:** Deterministic kernel/competition/V6 test scripts, offline eval harnesses, `README.md`, `ARCHITECTURE.md`, and `docs/*`.
- **Human Decisions, Modifications & Verification:**
  - Requested pivoting from OpenAI-first to Gemini-first planner (`gemini-3.5-flash-lite`) with deterministic fallback and Neon PostgreSQL (Singapore).
  - Directed UI simplifications (unified single website with `Manage` tab, hiding raw technical jargon from customers, removing duplicate CTAs, free-text allergens/cities, mobile-app layout, required cancellation reason, UPI/COD options, mandatory delivery address, UPI QR scanner, and brain games with reasonable capped coupons).
  - Verified live local execution, GitHub repo setup, Neon database provisioning, and commits on `github.com/Abhignya005/swiggyai`.
- **Known Limitations of AI-Generated Code:** High feature breadth creates extra cognitive/V6 modules whose persistence uses bounded in-memory prototype maps (`GenieDecisionReceipt`, `GenieDispute`), synthetic evaluation data can inflate offline metrics (`1.0` RAG ablation), and full multi-region/load testing has not been performed.

---

## Limitations

- Seeded catalog covers **6 cities** (`120` restaurants, `3,000` dishes); real merchant inventory is not connected.
- Delivery map/rider pin (`simulated: true`), order lifecycle timer (`next_transition_at`), ETA ML model, `GenieReverse` offers, `GenieNegotiator` merchant agents, and `GenieDispute` resolutions are **simulated**.
- Online payments (`UPI` QR/ID, `CARD`, `razorpay_test`) run in **sandbox mode** (`PAID_SANDBOX`); no real money moves.
- `RAG_EMBEDDING_PROVIDER` defaults to local hash-ngram fallback (`twiggy-hash-ngram-v1`) when neural embeddings are disabled.
- `GenieDecisionReceipt` and `GenieDispute` store data in bounded per-instance memory maps (reset on server restart/cold start).
- External MCP GUI clients (`Claude Desktop`, `Cursor`, `MCP Inspector`) have not been manually tested against `https://swiggyai.vercel.app/mcp` (protocol-level HTTP tests passed).
- `GET /api/evidence` reports `api_routes: 0` on Vercel serverless because `src/app/api` source files are not shipped at runtime (`78` routes verified during `npm run build`).

---

## Future Improvements

1. Deploy production build to **Vercel** (Singapore/Mumbai region near Neon PG) and verify live incognito + external MCP Inspector flows before **27 Dec 2026**.
2. Persist `GenieDecisionReceipt` and `GenieDispute` records in PostgreSQL tables instead of bounded in-memory maps.
3. Upgrade local hash-ngram embeddings to live neural embeddings (`pgvector` HNSW index) and train ETA predictor on real delivery telemetry.
4. Connect real UPI/Razorpay test webhooks and live courier GPS sockets for authorized partner kitchens.
5. Expand allergen knowledge coverage with merchant-verified supplier data and strict automated CI secret scanning (`gitleaks`).

---

## Key Documentation
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Complete system architecture, ER model, security & trade-offs
- [`docs/FINAL_VERIFICATION_REPORT.md`](docs/FINAL_VERIFICATION_REPORT.md) — Actual regression log & Phase 13 submission checklist
- [`docs/AI_INTERVIEW_PREPARATION.md`](docs/AI_INTERVIEW_PREPARATION.md) — Beginner-friendly walkthrough & interview Q&A mapped to source files
- [`docs/MCP_CONNECTION_GUIDE.md`](docs/MCP_CONNECTION_GUIDE.md) — `/mcp` setup & strict 8-tool mode
- [`docs/V6_ARCHITECTURE.md`](docs/V6_ARCHITECTURE.md) — V6 flagship negotiation & status matrix
