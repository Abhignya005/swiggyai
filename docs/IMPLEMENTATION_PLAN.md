# Twiggy Genie 2.0 — Implementation Plan & Dependency Graph

## Dependency Graph

```mermaid
flowchart LR
    P0["Phase 0: Audit"] --> P1["Phase 1: Core Hardening\n(Auth, RBAC, Idempotency, State Machine, Cache)"]
    P1 --> P2["Phase 2: Hybrid RAG\n(pgvector + FTS + RRF)"]
    P1 --> P5["Phase 5: Budget Optimizer\n(Paise DP / Greedy)"]
    P1 --> P6["Phase 6: Memory & Prefs"]
    P1 --> P7["Phase 7: Ingredient Graph"]
    P1 --> P8["Phase 8: GenieGuard Security"]
    P1 --> P11["Phase 11: Predictive ETA ML"]
    P1 --> P13["Phase 13: Nutrition Engine"]
    P1 --> P14["Phase 14: Spending Analytics"]
    P1 --> P15["Phase 15: Proactive Notifications"]
    P1 & P7 & P8 --> P16["Phase 16: Payments & Merchant"]
    P5 & P7 --> P4["Phase 4: Group Ordering"]
    P2 & P7 --> P12["Phase 12: Substitutions"]
    P2 & P6 & P7 --> P9["Phase 9: Explainable AI"]
    P2 & P4 & P5 & P6 & P7 & P8 & P9 & P12 & P13 & P14 --> P3["Phase 3: Multi-Agent Orchestrator"]
    P3 --> P10["Phase 10: Multilingual & Voice"]
    P3 --> P19["Phase 19: Observability"]
    P2 & P4 & P5 & P6 & P9 & P11 & P12 & P13 & P14 & P15 --> P17["Phase 17: MCP v2 Tools"]
    P16 & P17 & P19 & P10 --> P18["Phase 18: Frontend Upgrade"]
    P18 --> P20["Phase 20: 600+ Case Eval Suite"]
    P20 --> P21["Phase 21: Research Benchmarks"]
    P20 --> P22["Phase 22: CI/CD & Readiness"]
    P21 & P22 --> P23["Phase 23: Complete Docs"]
```

## Guiding Design Principles
1. **Modular monolith** inside existing `src/lib/*` + Next.js App Router — zero unnecessary microservices.
2. **Single safety kernel** (`src/lib/commerce/kernel.ts`) remains the sole authority for all state-changing operations.
3. **Additive, idempotent SQL migrations** under `db/migrations/` so existing Neon Postgres data is strictly preserved.
4. **Zero fake features** — every API, MCP tool, and UI control executes real database/kernel logic.
5. **Backward compatibility** — all 8 original MCP tools, `/api/eval/token`, and the original 55 M6 eval cases remain green.

