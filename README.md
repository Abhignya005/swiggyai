# Twiggy Genie — Zero-Trust, MCP-Enabled Agentic Food Commerce

> **Understand naturally. Decide intelligently. Order securely.**  
> **Repository:** https://github.com/Abhignya005/swiggyai · Owner: **Bodikela Abhignya**  
> *(Independent competition/educational project — not affiliated with Swiggy, Zomato, or AccioJob.)*

Twiggy Genie treats **every AI planner and every merchant description as untrusted**. Users browse through a Swiggy/Zomato-style unified liquid-glass app, speak or chat naturally (English, Hindi, Hinglish, Telugu), or connect external MCP clients (Claude Desktop, Cursor, MCP Inspector) to `/mcp`—while a **deterministic commerce kernel** enforces diet, Jain, allergen, budget, prompt-injection, confirmation-lease, and checkout rules strictly in code.

## Key Differentiators
- **Deterministic Zero-Trust Commerce Kernel** (`src/lib/commerce/kernel.ts`): Hard firewall for `VEG`, `PURE_VEG`, `JAIN`, `VEGAN`, `EGGETARIAN`, standard allergens, custom free-text allergens, negation-safe keywords, closed restaurants, and tri-state Ingredient Knowledge Graph checks.
- **Deterministic Conversational Quantity Ops** (`src/lib/chat/quantity.ts`): Fixes the classic LLM `"make it two"` bug by parsing `SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, and `REMOVE` **before** LLM tool calling, resolving cart targets safely, and asking 1 clarifying question when ambiguous.
- **Interactive Smart Recommendation Cards & Decision Evidence** (`src/lib/chat/recommendations.ts`, `src/components/GenieRecommendationCards.tsx`): Live DB-verified cards (never parsed from LLM prose) with 6 ranking modes (`Balanced`, `Lowest Total`, `Fastest ETA`, `Top Rated`, `Variety`, `My Match`), side-by-side comparison (2–3 items), and expandable **`Why Genie chose this`** (`VERIFIED` / `ESTIMATED` / `UNKNOWN`).
- **One-Click Experience Genie Demo Mode & Live Security Lab**: 6 interactive scenarios + an isolated 8-assertion GenieGuard adversarial suite (`/api/demo/security-lab`, no admin role needed) + live read-only Project Evidence dashboard (`/api/evidence`).
- **Remote Streamable HTTP MCP (`/mcp`)**: All **8 required contract tools** listed first (`57` tools total; `MCP_LEGACY_STRICT=true` restricts to the 8).
- **Twiggy Genie 6.0 Flagship Commerce** (`src/lib/v6/`, `V6CommerceStudio.tsx`): **GenieMealCompiler** (NL → Zod spec → hard/soft constraints + conflict debugger), **GenieFair** (integer-paise true payable cost), **GenieReverse** (simulated competing merchant offers), **GenieNegotiator** (bounded 3-round AI-to-AI protocol), **GenieDecisionReceipt** (canonical SHA-256, ownership-checked), **GenieFoodDNA** (taste vectors + provenance), **GenieQuality** (documentation completeness score), and **GenieDispute** (simulated post-order issue workflow).
- **Modern Unified App UI**: Obsidian Liquid Glass (dark) / Pearl Porcelain (light), live restaurant feed, in-menu search & Veg/Non-Veg markers, desktop live cart panel, bidirectional voice (Web Speech STT + TTS), UPI/COD/Card sandbox checkout, simulated live delivery route map, and required cancellation reasons.

## Architecture
```text
Web / Voice / External MCP Clients (Claude, Cursor, MCP Inspector)
                    │
        Auth & RBAC (scrypt + HttpOnly Cookie + SHA-256 Bearer)
                    │
   ┌────────────────┴──────────────────┐
   │  REST (/api/*, 74 routes)         │  Streamable HTTP (/mcp)
   └────────────────┬──────────────────┘
                    ▼
   Global Cognitive Workspace & Planners (Gemini -> OpenAI -> Deterministic EN/HI/Hinglish/TE)
   + Quantity Intent Interceptor (SET / INCREMENT / DECREMENT / MULTIPLY / REMOVE)
   + Smart Recommendation & Evidence Engine
                    │
                    ▼
   Shared Zod-Validated invokeMcpTool() Boundary
                    │
                    ▼
   Deterministic Commerce Kernel (kernel.ts) + GenieGuard Sanitizer/Fencing
   + Ingredient Knowledge Graph + Single-Use SHA-256 Confirmation Leases
   + Formal Order State Machine (next_transition_at) + Simulated Route Telemetry
                    │
                    ▼
   Neon PostgreSQL 18.7 (Singapore)  [with node:sqlite local dev/test fallback]
```

## Required Eval Token & MCP Contract

```bash
curl -sS -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500,"address":"12 MG Road"}'
```

Returns a scoped Bearer token usable on `/mcp`. See [`docs/MCP_CONNECTION_GUIDE.md`](docs/MCP_CONNECTION_GUIDE.md) for MCP Inspector, Cursor, and Claude Desktop setup.

Required 8 tools (always listed first): `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Quick Start

```bash
npm install
cp .env.example .env.local   # Configure DATABASE_URL and optional GEMINI_API_KEY (never commit .env.local)
npm run db:seed              # Idempotent seed: 120 restaurants, 3,000 dishes, 5 demo accounts
npm run ingest:v2            # Ingredient graph, nutrition, RAG embeddings, synthetic ETA model
npm run dev                  # Open http://localhost:3000
```

## Verification & Evaluation Results

| Command | Status / Result | Notes |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict TypeScript (`0` errors) |
| `npm run test:kernel` | PASS | Sanitizer, allergens, leases, replay, cancellation, isolation |
| `npx tsx scripts/test-competition.ts` | PASS | Quantity `SET`/`INC`/`MULT`/`DEC`/`REM`, ambiguity, card integrity, MCP 8-tool & strict mode |
| `npx tsx scripts/test-v6.ts` | **8 / 8 (100%)** | MealCompiler, conflict debugger, Reverse offers, 3-round Negotiator, DecisionReceipt SHA-256 & isolation, FoodDNA, Dispute, 57 MCP tools |
| `npm run eval:run` (M6 Core) | **55 / 55 (100%)** | `eval/results.json`: 40/40 intents, 15/15 traps, `0` violations, `1.87` avg tool calls, `p50=32ms`, `p95=59ms`, `$0.00` (`deterministic+mcp-direct`) |
| `npm run eval:v2` | **600 / 600 (100%)** | `2168ms` (offline) |
| `npm run eval:v3` | **1,200 / 1,200 (100%)** | `6446ms` (offline) |
| `npm run eval:v4-v5` | **2,260 / 2,260 (100%)** | `11734ms` (offline) |

*(Evaluation tables reflect actual offline/deterministic executions and artifacts. Live LLM cost/latency vary when Gemini/OpenAI keys are enabled.)*

## Simulated & Sandbox Disclosures
- Delivery map & moving rider pin are **simulated** (`simulated: true`, city-anchored Bézier routes).
- Order stages advance via a persisted timer simulator (`next_transition_at`).
- Payments (`UPI`, `CARD`, `razorpay_test`) run strictly in **sandbox mode** (`PAID_SANDBOX`); no real charges occur.
- Partner catalog covers **6 seeded cities** (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, `Chennai`).
- V6 **GenieReverse** offers, **GenieNegotiator** merchant agents, and **GenieDispute** resolutions are **simulated** from the seeded catalog (no invented discounts or real merchant commitments). Decision receipts and dispute logs use bounded in-memory prototype stores per server instance.

## Documentation
- [`docs/COMPETITION_SUBMISSION.md`](docs/COMPETITION_SUBMISSION.md) — 50-word pitch, 150-word description, differentiators & judge Q&A
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — 3-minute live demo script
- [`docs/MCP_CONNECTION_GUIDE.md`](docs/MCP_CONNECTION_GUIDE.md) — `/mcp` setup & strict mode guide
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — Honest scope & disclosures
- [`docs/V6_ARCHITECTURE.md`](docs/V6_ARCHITECTURE.md) — Twiggy Genie 6.0 architecture, negotiation sequence diagram & honest status matrix
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Deep system architecture
