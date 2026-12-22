# Twiggy Genie 2.0 — Architecture Overview

*(Updated incrementally as phases complete — verified against live codebase.)*

```mermaid
flowchart TD
    subgraph Clients["Clients"]
        Web["Genie Web App (Next.js 15)\nChat • Discovery • Group • Budget\nTracker • Analytics • Memory • Merchant • Admin"]
        MCPClient["External MCP Clients\n(Claude / Cursor / Inspector)"]
        Webhook["Payment Webhooks\n(Razorpay Test / Mock)"]
    end

    subgraph Edge["Auth, RBAC, Rate-Limit & API Layer"]
        Auth["Auth & Session Renewal\n(HttpOnly Cookie + Bearer SHA-256 + RBAC)"]
        RL["Cache & Rate-Limit Adapter\n(Optional Upstash Redis + Safe Fallback)"]
        API["REST API Routes (/api/*)\n+ Header-only SSE + Cron"]
        MCPSrv["Remote MCP Server (/mcp)\n8 Core + V2 RBAC-Scoped Tools"]
    end

    subgraph Intelligence["AI & Optimization Layer"]
        Orch["Bounded Multi-Agent Orchestrator\n(Depth/Budget/Loop/Timeout/Trace ID)"]
        RAG["Hybrid RAG Engine\n(pgvector + FTS + SQL Filters + RRF)"]
        LLM["Gemini 3.5 Flash-Lite → OpenAI/OR → Deterministic EN/HI/TE"]
        Opt["DP/Knapsack Budget & Group Solver (Paise-exact)"]
        Rec["Personalization + Explainer + Substitutions + Nutrition"]
        ML["ETA Predictor (Synthetic Linear/Ensemble + Det. Fallback)"]
    end

    subgraph Security["Zero-Trust Authority"]
        GG["GenieGuard\n(Risk Classifier • Redaction • Quarantine • Security Events)"]
        Kernel["Centralized Safety Kernel (kernel.ts)\nDiet/Jain • Ingredient Graph • Allergens\nIdempotency • SHA-256 Leases • >₹2k Step-Up • Order FSM"]
    end

    subgraph Storage["Neon PostgreSQL 18.7 (pgvector 0.8.7) / Local SQLite Fallback"]
        DB[("Core + V2 Additive Migrations\n(orders, leases, idempotency, embeddings, graph,\ngroups, prefs, nutrition, payments, notifications,\nsecurity_events, request_traces, ml_models)")]
    end

    Web & MCPClient & Webhook --> Auth --> RL --> API & MCPSrv
    API & MCPSrv --> Orch --> LLM & RAG & Opt & Rec & ML
    Orch & API & MCPSrv --> GG --> Kernel --> DB
    RAG & ML & Rec --> DB
```

See detailed module docs under `docs/` as each phase is verified.

