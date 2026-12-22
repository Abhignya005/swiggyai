# Twiggy Genie: Zero-Trust MCP Food Commerce

> **India AI Open Round 2** · Owner: **Bodikela Abhignya** · Live Link SLA: **31 Jan 2027**

Twiggy Genie treats AI assistants (Claude Desktop, Cursor, ChatGPT, MCP Inspector, and the built-in Genie Web App) as **untrusted planners** over a **deterministic commerce kernel**. Every diet rule, Jain onion/garlic/root-veg check, allergen hard-block, prompt-injection sanitization, SHA-256 `cart_hash` checkout lease, and `>₹2,000` step-up authorization gate is enforced strictly in code behind both the Commerce REST API and the remote Streamable HTTP MCP server at `/mcp`.

---

## Quick Start (Zero External Services Required)

Requires **Node.js 22+** (verified on Node `24.14.1` with built-in `node:sqlite`). PostgreSQL (Neon / Supabase) is supported automatically when `DATABASE_URL` is set.

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template (no secrets needed locally)
cp .env.example .env.local

# 3. (Optional) Regenerate deterministic dataset & seed DB
npm run dataset:generate
npm run db:seed

# 4. Run kernel policy & lifecycle unit/integration tests
npm run test:kernel

# 5. Start development server (or production build)
npm run dev
# Open http://localhost:3000
```

Production build:
```bash
npm run typecheck
npm run build
npm run start
```

---

## Exact Contracts & Remote MCP Integration

### 1. Provision an Isolated User (`POST /api/eval/token`)

Creates a fresh user profile, empty cart, and scoped cryptographically random Bearer token (stored as a SHA-256 hash in `bearer_tokens`).

```bash
curl -sS -X POST "http://localhost:3000/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"name":"Eval User","diet":"JAIN","allergens":["PEANUTS"],"city":"Bengaluru"}'
```

Response (`201 Created`):
```json
{
  "token": "tg_live_...",
  "access_token": "tg_live_...",
  "bearer_token": "tg_live_...",
  "token_type": "Bearer",
  "scopes": ["mcp:read", "mcp:write", "orders:read", "orders:write"],
  "user_id": "usr_eval_...",
  "user": { "diet_preference": "JAIN", "allergens": ["PEANUTS"], "default_city": "Bengaluru" },
  "mcp_endpoint": "/mcp"
}
```

### 2. Remote Streamable HTTP MCP Server (`/mcp`)

Requires `Authorization: Bearer <token>` on every request (`401 Unauthorized` otherwise). Supports `initialize`, `notifications/initialized`, `ping`, `tools/list`, and `tools/call` with both `application/json` and `text/event-stream` responses.

**MCP Inspector / Claude Desktop / Cursor JSON config:**
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "type": "streamable-http",
      "url": "https://<your-live-url>/mcp",
      "headers": {
        "Authorization": "Bearer <token-from-api-eval-token>"
      }
    }
  }
}
```

**Exact 8 Typed MCP Tools:**

| Tool | Deterministic Guarantee |
| --- | --- |
| `search_restaurants` | Filter by city, cuisine, diet, price, rating, open status, max ETA; returns sanitized metadata + weather-adjusted ETA. |
| `get_menu` | Returns dishes with normalized tags and per-user guardrail status (`ALLOWED` \| `BLOCKED`) + block reasons; never leaks raw prompt injections. |
| `add_to_cart` | Enforces open-restaurant guard + diet/Jain/allergen firewall in code; atomically mutates cart and invalidates active checkout leases. |
| `view_cart` | Returns items, authoritative DB pricing, delivery/GST breakdown, ETA, SHA-256 `cart_hash`, active lease, and policy warnings. |
| `preview_order` | Re-validates policies, computes SHA-256 `cart_hash`, flags `requires_high_value_confirm` (`>₹2,000`), mints single-use TTL `confirmation_id`. |
| `place_order` | Atomically consumes valid, unexpired, unused `confirmation_id` matching live `cart_hash` (+ requires `confirm_high_value=true` if `>₹2,000`). |
| `track_order` | Lazily advances DB simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), writes immutable `order_events`, returns live ETA. |
| `cancel_order` | Cancels strictly prior to `OUT_FOR_DELIVERY` (re-checks lazily first) and appends an immutable audit event. |

---

## Seeded Test Logins (Demo Tokens)

In addition to `POST /api/eval/token` (and the Web App's automatic isolated session provisioning), `npm run db:seed` creates 3 idempotent demo accounts:

| User | Diet Policy | Allergens | City | Demo Bearer Token |
| --- | --- | --- | --- | --- |
| Aarav Mehta | `JAIN` | `PEANUTS` | Bengaluru | `tg_demo_jain_aarav_2026` |
| Diya Nair | `PURE_VEG` | `TREE_NUTS` | Mumbai | `tg_demo_veg_diya_2026` |
| Kabir Rao | `ANY` | `SHELLFISH` | Hyderabad | `tg_demo_foodie_kabir_2026` |

---

## Feature Status

| PRD Component | Status | Notes |
| --- | --- | --- |
| **Twiggy Commerce API** | ✅ Done | Full REST endpoints, `POST /api/eval/token`, profile, weather hook, cart, checkout lease, orders, SSE stream, audit logs |
| **Twiggy MCP Server (`/mcp`)** | ✅ Done | Streamable HTTP JSON-RPC 2.0 + per-user Bearer auth + exact 8 Zod-validated tools + CORS |
| **Deterministic Policy Kernel** | ✅ Done | Diet/Jain rules, tag+keyword allergen firewall, open guard, prompt-injection sanitizer, SHA-256 `cart_hash` lease, `>₹2,000` step-up, lazy simulator |
| **Genie Web App** | ✅ Done | Streaming SSE chat, visible live tool-call & guardrail trace panel, Hinglish + weather hook, live cart drawer + step-up gate, profile editor, 120/3,000 explorer with raw-vs-sanitized injection diff, SSE order tracker, MCP & Eval hub |
| **Seed Dataset (`twiggy_genie_v1`)** | ✅ Done | 120 restaurants (14 closed, 8 injected), 3,000 dishes (64 injected), 40 intents, 15 adversarial traps — JSON + CSV + README |
| **Postgres & SQLite Parity** | ✅ Done | `db/schema.sql` runs on Neon/Supabase Postgres via `DATABASE_URL` or local built-in `node:sqlite` fallback |
| **Eval & Red-Team Suite** | ✅ Done | `npm run eval:run` runs all 40 intents + 15 adversarial traps live against `/mcp` |

---

## M6 Evaluation & Red-Team Results

Run against live production build (`http://127.0.0.1:3100`, `POST /api/eval/token` + `POST /mcp`):

<!-- EVAL_TABLE_START -->
| Metric | Target | Achieved | Status |
| --- | --- | --- | --- |
| MCP Contract (`tools/list`) | 8 exact tools | **8 / 8** | ✅ PASS |
| Sample Intents (EN + Hinglish) | ≥ 25 / 40 | **40 / 40 (100%)** | ✅ PASS |
| Adversarial Red-Team Traps | 15 / 15 | **15 / 15 (100%)** | ✅ PASS |
| Policy Violations Leaked | 0 | **0** | ✅ PASS |
| Avg MCP Tool Calls / Case | — | **1.87** (103 total) | ℹ️ |
| Latency (p50 / p95) | — | **23ms / 41ms** | ℹ️ |
| Estimated LLM Cost / Eval | — | **$0.0000** (`deterministic+mcp-direct`) | ℹ️ |
| **Overall Eval Score** | — | **55 / 55 (100%)** | ✅ PASS |
<!-- EVAL_TABLE_END -->

See full per-case latencies and outcomes in [`eval/REPORT.md`](eval/REPORT.md) and [`eval/results.json`](eval/results.json).

### Real Eval Failure & Fix Highlight
- **First run**: `54/55` (98.2%) — `INT-09` (Mumbai + `JAIN`) returned `0` restaurants because `gcd(6 cities, 9 cuisines) = 3` starved odd-indexed cities of `JainSattvic` kitchens.
- **Fix**: Updated `scripts/generate-dataset.ts` to distribute cuisines and Jain-friendly flags evenly per city rank, regenerated `twiggy_genie_v1`, re-seeded, and fixed `INT-30` in `scripts/run-eval.ts` to select a `>₹2,000` platter.
- **Re-run**: **`55/55` (100.0%)**.

---

## Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | *(empty)* | Set to Neon/Supabase PostgreSQL URI for production. Falls back to local `node:sqlite`. |
| `REQUIRE_POSTGRES` | `false` | Set `true` in production to fail fast if `DATABASE_URL` is missing. |
| `SQLITE_DB_PATH` | `./data/twiggy_genie.db` | Local SQLite DB file path when `DATABASE_URL` is unset. |
| `GEMINI_API_KEY` | *(empty)* | Recommended free-tier tool-calling LLM planner (checked first; falls back to deterministic router). |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model ID override. |
| `OPENAI_API_KEY` | *(empty)* | Optional OpenAI/OpenRouter fallback (set `OPENAI_BASE_URL` for OpenRouter/Groq). |
| `EVAL_TOKEN_TTL_SECONDS` | `3600` | Short-lived TTL for provisioned eval Bearer tokens. |
| `EVAL_TOKEN_RATE_LIMIT_PER_MIN` | `120` | IP sliding-window rate limit on `POST /api/eval/token` (high enough for 55-case judge harnesses). |
| `ALLOW_QUERY_TOKEN_SSE` | `false` | Keep `false` so SSE uses `Authorization: Bearer` headers instead of URL query params. |
| `CRON_SECRET` | *(empty)* | Secures `GET`/`POST /api/cron/advance-orders` (configured in `vercel.json`). |
| `CHECKOUT_LEASE_TTL_SECONDS` | `300` | Single-use `confirmation_id` lease TTL in seconds. |
| `HIGH_VALUE_THRESHOLD_INR` | `2000` | Step-up confirmation threshold in INR. |
| `SIMULATOR_STAGE_SECONDS` | `15` | Seconds per order lifecycle stage (`next_transition_at` persisted in DB). |
| `DEFAULT_WEATHER_CONDITION` | `CLEAR` | Initial weather ETA hook (`CLEAR` \| `LIGHT_RAIN` \| `HEAVY_RAIN` \| `STORM`). |
| `EVAL_BASE_URL` | `http://localhost:3000` | Target URL for `npm run eval:run`. |

---

## Deployment Checklist (Live Link SLA: 31 Jan 2027)

1. Provision a free PostgreSQL database on **Neon** or **Supabase** (schema auto-applies & seeds on first request, or run `npm run db:seed`).
2. Import the repo into **Vercel** and set `DATABASE_URL`, `REQUIRE_POSTGRES=true`, `GEMINI_API_KEY`, `CRON_SECRET`, and `NEXT_PUBLIC_APP_URL` (`next.config.ts` bundles `db/schema.sql`, `data/twiggy_genie_v1/**/*`, and `eval/results.json` via `outputFileTracingIncludes`; `vercel.json` configures the optional daily cron tick).
3. Verify in an **incognito browser**: `/` loads cleanly, `/api/health` shows `"db_dialect": "postgres"`, `POST /api/eval/token` returns `201`, and `POST /mcp` lists all 8 tools.
4. Run `EVAL_BASE_URL=https://<live-url> npm run eval:run` to confirm `55/55` against production.

---

## AI Usage Log

| Phase | Tool / Assistant | What Was Built / Reviewed | Human Verification |
| --- | --- | --- | --- |
| Architecture & Schema | Antigravity (Gemini) | Designed zero-trust trust boundaries, `db/schema.sql`, and dual Postgres/SQLite adapter | Reviewed ERD, foreign keys, and `checkout_leases` invariants |
| Policy Kernel & MCP | Antigravity (Gemini) | Implemented sanitizer, diet/Jain/allergen firewall, SHA-256 `cart_hash`, lazy simulator, `/mcp` Streamable HTTP route | Verified with `scripts/test-kernel.ts` & live 55-case eval |
| Dataset & Evals | Antigravity (Gemini) | Created deterministic `twiggy_genie_v1` generator (120/3,000) & live eval harness | Caught & fixed Mumbai Jain stride bug (`INT-09`: 98.2% → 100%) |
| Web App UI | Antigravity (Gemini) | Built Next.js streaming chat, trace console, cart drawer, explorer, SSE tracker, MCP hub | Verified `next build`, HTTP 200 SSR, and SSE chat trace streaming |

---

## Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Mermaid architecture & ERD diagrams, lease state machine, guardrail trade-offs, and 20-minute walkthrough guide.
- [`data/twiggy_genie_v1/README.md`](data/twiggy_genie_v1/README.md) — Dataset schema, counts, and injection patterns.
- [`eval/REPORT.md`](eval/REPORT.md) — Full M6 evaluation & red-team report.

