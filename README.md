# Twiggy Genie 2.0: Zero-Trust Agentic MCP Food Commerce

> **India AI Open Round 2** · Owner: **Bodikela Abhignya** · Live Link SLA: **31 Jan 2027**

Twiggy Genie 2.0 is a modular monolith food-commerce platform built on **Next.js 15, TypeScript, Neon PostgreSQL 18.7 (`pgvector`-ready), Gemini `gemini-3.5-flash-lite`, and Streamable HTTP MCP (`/mcp`)**. It treats AI assistants as **untrusted planners** over a **deterministic safety kernel**.

## Key Capabilities

- **Zero-Trust Commerce Kernel** ([kernel.ts](src/lib/commerce/kernel.ts)): Diet/Jain/allergen firewall (structured tags + negation-safe keywords + Ingredient Knowledge Graph), prompt-injection sanitization & structural fencing (`description_fenced`), SHA-256 `cart_hash`, single-use `confirmation_id` leases, `>₹2,000` step-up gate, transactional idempotency keys, and formal order state machine (`next_transition_at` + immutable `order_events`).
- **Persistent Auth & RBAC** ([tokens.ts](src/lib/auth/tokens.ts), [rbac.ts](src/lib/auth/rbac.ts)): `HttpOnly`/`SameSite=Lax`/`Secure` cookies + SHA-256 Bearer tokens, same-user token rotation (`/api/auth/renew`), logout revocation, and `CUSTOMER` / `MERCHANT` / `ADMIN` / `EVAL` role separation.
- **Hybrid RAG Food Discovery** ([hybrid.ts](src/lib/rag/hybrid.ts)): Reciprocal Rank Fusion over lexical + 96-dim semantic n-gram embeddings (optional Gemini embeddings) with hard diet/allergen/availability filters applied **before** ranking.
- **Multi-Agent Orchestrator & LLM Planners** ([orchestrator.ts](src/lib/agents/orchestrator.ts), [llm-planner.ts](src/lib/chat/llm-planner.ts)): Gemini `gemini-3.5-flash-lite` (`x-goog-api-key`) → OpenAI/OpenRouter fallback → deterministic EN/HI/Hinglish/TE/Te-EN fallback.
- **Group Ordering & Paise-Exact Budget Optimizer** ([groups.ts](src/lib/commerce/groups.ts), [budget-optimizer.ts](src/lib/commerce/budget-optimizer.ts)): Constraint-based multi-participant feasibility solver (privacy-safe) + integer-paise 0/1 DP knapsack / greedy meal optimizer.
- **Ingredient Graph, Nutrition, Substitutions & Explainability**: Tri-state allergen graph (`16` ingredients, `72` aliases, `10,013` links), sourced nutrition (`2,700` estimated + `300` intentional `UNKNOWN`), approval-gated substitutions, and grounded reason codes.
- **GenieGuard AI Security & Observability** ([genieguard.ts](src/lib/security/genieguard.ts), [telemetry.ts](src/lib/observability/telemetry.ts)): Risk classifier, secret redaction, merchant content quarantine, `security_events`, and `request_traces` cost/latency ledger (ADMIN-only).
- **Personalization Memory, Spending Analytics, Proactive Alerts & Payment Sandbox**: Consent-based preferences, real-order spending summaries with CSV export, deduplicated quiet-hour notifications, and HMAC-SHA256 verified webhook payment adapter (`mock` / `razorpay_test`).
- **Predictive Delivery ETA** ([eta-predictor.ts](src/lib/ml/eta-predictor.ts)): Clearly-labeled `SYNTHETIC_DEMO` ridge regression (70/15/15 split, `1.52m MAE`, `80%` interval coverage) with deterministic fallback.
- **Advanced MCP Contract** (`/mcp`): Preserves the **exact 8 core tools** (strict mode via `MCP_LEGACY_STRICT=true`) plus **12 V2 tools** (`20` total by default).
- **Multilingual Voice UI**: English, Hindi, Hinglish, Telugu, Telugu-English + browser-native Web Speech STT (review transcript before sending).

## Quick Start (Windows / macOS / Linux)

```bash
npm install
cp .env.example .env.local   # Add Neon DATABASE_URL & GEMINI_API_KEY (never commit .env.local!)
npm run db:seed              # Idempotent batched seed (120 restaurants, 3,000 dishes, 5 demo accounts)
npm run ingest:v2            # Seeds ingredient graph, nutrition, RAG embeddings, synthetic ETA model
npm run dev                  # Open http://localhost:3000
```

## Verification & Evaluation Results

| Suite | Result | Details |
| --- | --- | --- |
| `npm run typecheck` | ✅ PASS | Strict TypeScript (`0` errors) |
| `npm run build` | ✅ PASS | All **36** App Router routes + `/` (`127 kB` First Load JS) |
| `npm run test:kernel` | ✅ PASS | Sanitizer, negation-safe allergen, leases, replay, cancel, isolation |
| `npm run eval:run` (Original M6) | ✅ **55 / 55 (100%)** | 40/40 intents, 15/15 traps, `0` leaks, `p50=32ms`, `p95=59ms` |
| `npm run eval:v2` (V2 Expanded) | ✅ **600 / 600 (100%)** | 100 intent, 100 security, 100 diet/allergen, 50 multilingual, 75 checkout/HMAC, 50 FSM/RL, 50 fallback, 75 RAG (`0` violations) |

See full documentation under [`docs/`](docs/IMPLEMENTATION_PROGRESS.md):
- [`docs/ARCHITECTURE_V2.md`](docs/ARCHITECTURE_V2.md)
- [`docs/BASELINE_REPORT.md`](docs/BASELINE_REPORT.md)
- [`docs/SECURITY_THREAT_MODEL.md`](docs/SECURITY_THREAT_MODEL.md)
- [`docs/FEATURE_MATRIX.md`](docs/FEATURE_MATRIX.md)
- [`docs/IMPLEMENTATION_PROGRESS.md`](docs/IMPLEMENTATION_PROGRESS.md)
- [`docs/EVALUATION_REPORT.md`](docs/EVALUATION_REPORT.md)
- [`docs/RESEARCH_EXPERIMENTS.md`](docs/RESEARCH_EXPERIMENTS.md)
- [`ARCHITECTURE.md`](ARCHITECTURE.md)

## Seeded Demo Accounts (Public Non-Secret Sandbox Identifiers)

| Role | Token | Scope |
| --- | --- | --- |
| `CUSTOMER` (Jain + Peanuts) | `tg_demo_jain_aarav_2026` | Customer app & MCP |
| `CUSTOMER` (Pure Veg + Tree Nuts) | `tg_demo_veg_diya_2026` | Customer app & MCP |
| `CUSTOMER` (Any + Shellfish) | `tg_demo_foodie_kabir_2026` | Customer app & MCP |
| `MERCHANT` (`rest_001`) | `tg_demo_merchant_rest001_2026` | Manage `rest_001` menu & quarantine |
| `ADMIN` | `tg_demo_admin_ops_2026` | GenieGuard Security & AI Observability |

## Optional Integrations (Disabled by Default)
- **Upstash Redis:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (falls back to bounded memory + Postgres version invalidation)
- **Razorpay Test Mode:** `PAYMENT_PROVIDER=razorpay_test`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (defaults to `mock`)
- **Gemini Neural Embeddings:** `RAG_EMBEDDING_PROVIDER=gemini` (defaults to local `twiggy-hash-ngram-v1`)
- **Langfuse:** `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` (defaults to `request_traces` DB ledger)
