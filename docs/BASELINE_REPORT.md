# Twiggy Genie 2.0 — Baseline Audit Report (Phase 0)

**Audit Date:** 2026-12-22  
**Repository:** `c:\Users\abhignya\OneDrive\Desktop\swiggyai` (`main` @ `65ac2c4`)

## 1. Verified Baseline Stack
| Component | Verified Value |
| --- | --- |
| Framework | Next.js `15.5.31` (App Router), React `19`, TypeScript `5.8`, Tailwind CSS `3.4` |
| Validation & DB Drivers | `zod ^3.24.2`, `pg ^8.13.3` |
| Runtime | Node.js `v24.14.1` (built-in `node:sqlite` for local fallback) |
| Hosted Database | **Neon PostgreSQL 18.7** (AWS `ap-southeast-1`, Singapore) |
| Available PG Extensions | `vector` (`0.8.7`, not yet installed), `pg_trgm` (`1.6`, not yet installed) |
| Live DB Tables (11) | `bearer_tokens`, `cart_items`, `carts`, `checkout_leases`, `dishes`, `guardrail_audit_logs`, `order_events`, `orders`, `restaurants`, `runtime_settings`, `users` |
| Live DB Counts | `120` restaurants, `3,000` dishes, `7` users, `1` order |
| Primary LLM | Google Gemini `gemini-3.5-flash-lite` via `x-goog-api-key` header (verified live `$0.000572`/turn) |
| Fallback Planners | OpenAI / OpenRouter compatible tool calling → deterministic EN/Hinglish router |
| MCP Contract | Remote Streamable HTTP `/mcp` with `8` exact tools |
| Baseline Tests | `tsc --noEmit` PASS, `npm run test:kernel` PASS, `next build` PASS, M6 Eval `55/55` (40 intents + 15 traps) |
| Secrets Hygiene | `.env.local` gitignored; `.env.example` completely blank |

## 2. Existing Gaps Identified (Targeted by V2)
1. No `HttpOnly` persistent browser session cookie or same-user token rotation/renewal.
2. No `idempotency_keys` table protecting concurrent duplicate `place_order` calls.
3. No RBAC (`CUSTOMER`, `MERCHANT`, `ADMIN`, `EVAL`) or merchant/admin management surfaces.
4. Rate limiting is in-memory only (no optional Upstash Redis adapter or catalog cache).
5. No formal state-transition table module shared across track/cancel/cron.
6. No `pgvector` embeddings, FTS, or Hybrid RAG retrieval pipeline.
7. No bounded multi-agent orchestrator trace/loop/budget controls.
8. Missing: Group ordering, paise-exact budget optimizer, consent-based memory, ingredient knowledge graph, GenieGuard admin console, structured explainability, Telugu/voice, predictive ETA ML pipeline, food substitutions, nutrition metadata, spending analytics, proactive notifications, payment sandbox, observability telemetry, CI/CD, and 600+ case eval/benchmarking suite.

## 3. Risks & External Dependencies
- **Optional Paid Services:** Upstash Redis, Razorpay test mode, Langfuse, and OpenAI/OpenRouter are all implemented behind feature flags & optional env vars with safe local/Postgres fallbacks.
- **Historical Delivery Data:** No real-world Swiggy delivery log exists; Phase 11 uses a clearly labeled synthetic dataset + deterministic fallback and never reports synthetic metrics as production accuracy.
- **Embedding Model Availability:** Phase 2 supports both Gemini embeddings (`x-goog-api-key`) and deterministic local dense hash embeddings so CI/offline tests run cleanly without secrets.

