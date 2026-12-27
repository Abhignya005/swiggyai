# Twiggy Genie 6.0 — Autonomous Cognitive Commerce Architecture

> **Beyond Ordering. Intelligent Commerce.**  
> **Lifecycle:** `Understand → Compile → Discover → Compose → Negotiate → Compare → Verify → Approve → Execute → Explain → Learn`

## 1. Unified V6 Flagship Architecture

```mermaid
flowchart TB
    U["Customer / Voice / External MCP Client"] --> ENTRY["Auth & RBAC (scrypt + HttpOnly + SHA-256 Bearer)"]
    ENTRY --> REST["74 REST API Routes (/api/*)"]
    ENTRY --> MCP["Streamable HTTP /mcp (57 tools; 8 mandatory core first)"]

    REST --> COMP["GenieMealCompiler\n(Hard/Soft Constraints + Conflict Debugger)"]
    MCP --> COMP
    COMP --> DNA["GenieFoodDNA\n(Taste Vectors + Provenance + Cosine Similarity)"]
    COMP --> FUSION["GenieFusion\n(Main + Bread/Rice + Side Coherent Composition)"]
    COMP --> REV["GenieReverse\n(Simulated Competing Merchant Offers)"]
    REV --> NEG["GenieNegotiator\n(Bounded 3-Round AI-to-AI Protocol)"]
    NEG --> FAIR["GenieFair\n(Integer-Paise True Payable Cost)"]
    FAIR --> QUAL["GenieQuality\n(Documentation Completeness Score)"]
    QUAL --> RCPT["GenieDecisionReceipt\n(Canonical SHA-256 Auditable Record)"]
    RCPT --> APPROVE["Explicit User Approval Required"]
    APPROVE --> KERNEL["Deterministic Commerce Kernel\n(kernel.ts + Diet/Allergen Firewall + Lease)"]
    KERNEL --> DB["Neon PostgreSQL 18.7 (Singapore) / SQLite"]
    KERNEL --> TRACK["Live SSE Tracking + Simulated Route Map"]
    TRACK --> DISP["GenieDispute\n(Post-Order Resolution Workflow)"]
```

## 2. Bounded AI-to-AI Negotiation Protocol (`GenieNegotiator`)

```mermaid
sequenceDiagram
    participant CA as Customer Agent
    participant MA as Merchant Agent (Simulated)
    participant VA as Verification Agent
    participant EA as Executive Agent
    participant U as Human User

    CA->>MA: R1 REQUEST_FOR_OFFER (people, budget, Jain, allergens)
    MA-->>CA: R1 OFFER (real catalog dishes & paise pricing)
    CA->>MA: R2 COUNTEROFFER (faster ETA / budget headroom)
    MA-->>VA: R2 ALTERNATIVE_PROPOSAL (no invented discounts)
    VA-->>EA: R2 VERIFICATION_RESULT (price, policy, allergen audit)
    EA-->>U: R3 OFFER_PROPOSED (requires explicit approval)
```

## 3. Feature Status Matrix (Honest Verification)

| Module | Status | Implementation |
| --- | --- | --- |
| **GenieMealCompiler** | IMPLEMENTED & TESTED | `src/lib/v6/meal-compiler.ts`, `POST /api/meal-compiler/compile` |
| **GenieFair (True Cost)** | IMPLEMENTED & TESTED | `src/lib/v6/true-cost.ts` (integer paise, server-side pricing) |
| **GenieReverse** | IMPLEMENTED & TESTED | `src/lib/v6/reverse-marketplace.ts`, `POST /api/marketplace/requests` (simulated offers clearly labeled) |
| **GenieNegotiator** | IMPLEMENTED & TESTED | `src/lib/v6/negotiator.ts` (bounded 3 rounds, simulated merchant agent) |
| **GenieDecisionReceipt** | IMPLEMENTED & TESTED | `src/lib/v6/decision-receipt.ts`, `GET /api/decision-receipts` (SHA-256, ownership-checked) |
| **GenieFoodDNA** | IMPLEMENTED & TESTED | `src/lib/v6/food-dna.ts`, `POST /api/food-dna/similar` (with provenance) |
| **GenieQuality** | IMPLEMENTED & TESTED | `src/lib/v6/quality.ts` (documentation completeness != safety probability) |
| **GenieFusion** | IMPLEMENTED | Integrated inside `compileMealRequest()` coherent meal assembly |
| **GenieDispute** | IMPLEMENTED & TESTED | `src/lib/v6/disputes.ts`, `GET/POST /api/orders/[id]/disputes` + Orders UI |
| **Intelligent Dinner Challenge** | IMPLEMENTED | `POST /api/v6/dinner-challenge` + `V6CommerceStudio.tsx` |
| **V1–V5 Preserved Features** | PRESERVED | Hybrid RAG, Cognitive OS, Voice STT/TTS, Vision, Live Map, Auth/RBAC, 50 prior MCP tools |
| **Full Ecosystem Extensions (Autopilot/RescuePlate/Family/Community/Truth/Multi-Restaurant)** | ROADMAP / PARTIAL | Existing V3–V5 Pantry/Events/Student/Household/FoodShare/Vision foundations preserved; full standalone V6 UIs deferred to avoid risking tonight's stable submission |

## 4. Security & Privacy Guarantees
- Mandatory diet, Jain, and allergen restrictions are **never** relaxed automatically (even on infeasible budgets).
- Simulated offers & negotiations **never** invent discounts and **never** authorize checkout alone.
- All cart mutations revalidate items through the deterministic commerce kernel, invalidating stale confirmation leases.
- `MCP_LEGACY_STRICT=true` exposes **strictly** the 8 required core contract tools.
- Feature flags live in `src/lib/v6/flags.ts`.

