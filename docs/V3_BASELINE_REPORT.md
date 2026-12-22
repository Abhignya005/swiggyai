# Twiggy Genie 3.0 — Verified Baseline Report

**Audit Date:** 2026-12-22  
**Branch:** `feat/v3-cognitive` (branched from `main` at `24d988e`)

## Verified Repository & Runtime Baseline
- **Framework**: Next.js `15.5.31` (`package.json` `^15.3.0`), React `19.0.0`, TypeScript `5.8.2`, Zod `3.24.2`, Tailwind CSS `3.4.17`.
- **Database**: Neon PostgreSQL (`db_dialect: "postgres"`) with local `node:sqlite` fallback (`./data/twiggy_genie.db`) when `DATABASE_URL` is unset. Schema uses `db/schema.sql` (11 core tables) + `db/migrations/001_v2_schema.sql` (23 V2 tables).
- **Seeded Dataset**: 120 restaurants (106 open, 14 closed), 3,000 dishes, 3,120 embeddings (`twiggy-hash-ngram-v1`, 96 dims), 10,013 ingredient-graph links, 2,700 nutrition rows.
- **Auth & RBAC Audit**:
  - `POST /api/eval/token` rate-limited (120/min/IP), 3,600s default TTL, strictly provisions `EVAL` role (`is_eval_user: true`) — cannot escalate to `MERCHANT` or `ADMIN`.
  - `src/lib/auth/rbac.ts` enforces `CUSTOMER`, `EVAL`, `MERCHANT` (`merchant_restaurant_id` scoped), and `ADMIN` permissions.
  - Seeded demo accounts (`tg_demo_merchant_rest001_2026`, `tg_demo_admin_ops_2026`) exist only for local/demo verification and are isolated from `/api/eval/token`.
- **MCP Server**: `/mcp` (Streamable HTTP `2025-03-26`, JSON + SSE) serving 8 core tools + 12 V2 tools (`MCP_LEGACY_STRICT=true` toggle available).

## Baseline Command Results (Observed)
| Check | Command | Result | Notes |
| --- | --- | --- | --- |
| TypeScript | `npm run typecheck` | **PASSED** (0 errors) | Strict `tsc --noEmit` |
| Kernel Tests | `npm run test:kernel` | **PASSED** | Sanitizer, leases, replay, cancellation, isolation |
| V2 Eval Suite | `npm run eval:v2` | **600/600 (100%)** in `2517ms` | 8 categories + RAG ablation (`hybrid` 29ms, 0 violations) |
| Production Build | `npm run build` | **PASSED** | `/` 30.1 kB, First Load JS 133 kB |
| ESLint | `npm run lint` | **NOT CONFIGURED** | `next lint` prompts interactively for initial `.eslintrc` setup |

## Audit Findings Addressed in V3
1. `docs/FEATURE_MATRIX.md` had stale `NOT STARTED` rows despite V2 features being implemented — updated to match verified reality.
2. Cognitive capabilities will be built cleanly under `src/lib/cognitive/` with server-side feature flags (`src/lib/cognitive/policies/feature-flags.ts`), additive migration `db/migrations/002_v3_cognitive.sql`, and strict user-ID isolation.

