# Twiggy Genie 3.0 — Implementation Plan

## Dependency-Ordered Phases
- **V3 Phase 0 — Audit & Baseline**: Repo audit, `feat/v3-cognitive` branch, baseline verification, threat model, feature flags, and V2 doc correction.
- **V3 Phase 1 — Cognitive Foundation**: `db/migrations/002_v3_cognitive.sql`, typed contracts (`src/lib/cognitive/core/types.ts`), feature flags, consent manager (`consent.ts`), attention & bounded working memory (`attention.ts`), and Cognitive Executive (`executive.ts`).
- **V3 Phase 2 — Cognitive Memory**: `GenieMind` Digital Taste Twin (`taste-twin/index.ts`) + Human-Inspired Multi-Memory System (`memory/index.ts`: Semantic, Episodic, Procedural, Working, Negative, Prospective, search/consolidation/deletion).
- **V3 Phase 3 — Context, Mood, Vision & Neural RAG**: `GenieSense` context fusion (`context/index.ts`), Expressed Mood Companion (`perception/mood.ts`), `GenieVision` multimodal analyzer (`perception/vision.ts` with untrusted OCR fencing & Gemini/fallback extraction), and neural embedding provider abstraction preserving `twiggy-hash-ngram-v1`.
- **V3 Phase 4 — Reasoning, Simulation, Reflection & Trust**: `GenieCouncil` 9-agent deliberation (`reasoning/council.ts`), `GenieImagine` immutable read-only counterfactual scenarios (`imagination/index.ts`), `GenieReflect` bounded planner–critic–verifier (`reflection/index.ts`), and `GenieTrust` provenance & evidence linker (`trust/index.ts`).
- **V3 Phase 5 — Lifestyle & Sustainability**: `GeniePantry` + recipe KB (`pantry/index.ts`), `GenieLife` daily/weekly planner (`lifestyle/planner.ts`), and `GenieEco` portion & waste intelligence (`sustainability/index.ts`).
- **V3 Phase 6 — Adaptive & Anticipatory**: `GenieLearn` consent-based preference learning + rollback (`learning/index.ts`), `GeniePredict` routine detection (`anticipation/index.ts`), and `GenieDiscover` MMR curiosity engine (`curiosity/index.ts`).
- **V3 Phase 7 — Social & Recovery**: `GenieDebate` fairness/voting group negotiation (`negotiation/index.ts`) and `GenieRescue` event-driven recovery engine (`recovery/index.ts`).
- **V3 Phase 8 — Merchant Intelligence**: `GenieWorld` privacy-preserving demand & search-gap analytics (`merchant-intelligence/index.ts`).
- **V3 Phase 9 — API & MCP Integration**: REST routes (`/api/cognitive/*`, `/api/pantry`, `/api/recipes`, `/api/meal-plans`, `/api/discovery`, `/api/sustainability`, `/api/merchant/intelligence`), SSE chat integration, and cognitive MCP tools.
- **V3 Phase 10 — Cognitive UI/UX**: Customer shells (**Home**, **Ask Genie**, **Explore**, **Meal Studio**, **My Genie**, **Orders**, **Profile**), Merchant/Admin/Dev consoles, expanded food visuals, and glassmorphism consistency.
- **V3 Phase 11–13 — Hardening, 1,200+ V3 Evals, Research Benchmarks & Docs**: Reproducible V3 eval suite, research ablation benchmarks (JSON + CSV), final build/typecheck, and full V3 documentation.

