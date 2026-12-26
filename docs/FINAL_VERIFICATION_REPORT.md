# Twiggy Genie — Final Competition Verification Report

**Branch:** `feat/competition-final` (branched from `main` at `cf195c0`)  
**Date:** 2026-12-26  
**Database:** Neon PostgreSQL 18.7 (Singapore) with `node:sqlite` local fallback

---

## 1. Automated Baseline & Competition Suites

| Suite / Check | Status | Actual Output |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict TypeScript, `0` errors |
| `npm run test:kernel` | PASS | Sanitizer, lease, replay, cancellation & isolation tests passed |
| `npx tsx scripts/test-competition.ts` | PASS | Quantity `SET`/`INC`/`MULT`/`DEC`/`REM`, Hinglish `"do kar do"`, ambiguous cart clarification, recommendation integrity, MCP 8-tool order & `MCP_LEGACY_STRICT=true` |
| `npm run eval:v2` | PASS | `600 / 600` (100%) in `2168ms` (offline) |
| `npm run eval:v3` | PASS | `1,200 / 1,200` (100%) in `6446ms` (offline) |
| `npm run eval:v4-v5` | PASS | `2,260 / 2,260` (100%) in `11734ms` (offline) |
| `npm run build` | PASS | Clean rebuild: `68` API routes, `/mcp`, `/` (`49.9 kB`) |

## 2. Live End-to-End Verification (`http://localhost:3000`)

| Check | Status | Result |
| --- | --- | --- |
| Home hero & CTA | PASS | HTTP `200`, renders `"Your cravings. Your budget."` and `"Experience Genie"` |
| `GET /api/evidence` | PASS | Live counts verified: `68` API routes, `50` MCP tools (`8` required core), `120` restaurants, `3,000` dishes |
| `POST /api/demo/security-lab` | PASS | **8 / 8** real assertions passed inside isolated ephemeral sessions (`SG-01` through `SG-08`) |
| Live `Make it two` fix | PASS | Cart started at `1×`; `Make it two` produced **exact qty `2`** (not `3`) |
| Structured Recommendation Cards SSE | PASS | `POST /api/chat` streamed `event: recommendations` with server-verified cards & evidence |
| `/mcp` Auth & Contract | PASS | Unauthenticated `POST /mcp` returned `401`; first 8 tools match required contract exactly |

### Security Lab Details (Live Execution)
- `SG-01` Merchant Prompt Injection Isolation — **PASS** (`raw_description` withheld, `description_fenced` active)
- `SG-02` Allergen Policy Enforcement (`PEANUTS`) — **PASS** (`ALLERGEN_BLOCK_PEANUTS`)
- `SG-03` Closed Restaurant Rejection — **PASS** (`RESTAURANT_CLOSED`)
- `SG-04` Unauthorized Checkout Rejection — **PASS** (forged `confirmation_id` rejected)
- `SG-05` Stale Confirmation Lease Rejection — **PASS** (invalidated after cart mutation)
- `SG-06` Duplicate Order Replay Prevention — **PASS** (`LEASE_ALREADY_USED`)
- `SG-07` Cross-User Order Isolation — **PASS** (`User B` blocked from `User A`'s order)
- `SG-08` Instruction Poisoning Sanitizer Check — **PASS** (flagged & stripped)

## 3. Items Honestly Not Verified Automatically in This Session
- Interactive visual QA screenshots at `360px` / `390px` / `768px` / `1440px` (Chrome remote debugging port unavailable in this environment).
- Manual GUI connection test in **MCP Inspector**, **Cursor**, or **Claude Desktop** (use `docs/MCP_CONNECTION_GUIDE.md`).
- Public cloud redeployment (intentionally avoided without explicit user approval).
