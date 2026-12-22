# Twiggy Genie 3.0 — Evaluation Report

## Summary of Executed Checks
- **`npm run typecheck`** (`tsc --noEmit`): **PASSED** (0 errors)
- **`npm run test:kernel`**: **PASSED** (deterministic kernel, sanitizer, SHA-256 lease, replay, cancellation, isolation)
- **`npm run eval:v2`**: **600/600 (100%)** in `1242ms`
  - RAG Ablation: `keyword` (`16ms`, `0` violations), `vector` (`16ms`, `0` violations), `hybrid` (`15ms`, `0` violations)
- **`npm run eval:v3`**: **1200/1200 (100%)** in `4094ms` ([eval/v3_results.json](file:///c:/Users/abhignya/OneDrive/Desktop/swiggyai/eval/v3_results.json), [eval/v3_benchmarks.csv](file:///c:/Users/abhignya/OneDrive/Desktop/swiggyai/eval/v3_benchmarks.csv))

## V3 Category Breakdown (1,200 Cases)
| Category | Total | Passed | Pass Rate |
| --- | --- | --- | --- |
| `taste_twin` | 80 | 80 | 100% |
| `cognitive_memory` | 120 | 120 | 100% |
| `context_attention` | 70 | 70 | 100% |
| `mood_awareness` | 40 | 40 | 100% |
| `multimodal_vision` | 80 | 80 | 100% |
| `counterfactual_sim` | 90 | 90 | 100% |
| `reflection_verifier` | 90 | 90 | 100% |
| `anticipation_routines` | 50 | 50 | 100% |
| `multi_agent_council` | 70 | 70 | 100% |
| `recovery_engine` | 70 | 70 | 100% |
| `pantry_recipes` | 70 | 70 | 100% |
| `meal_planning` | 70 | 70 | 100% |
| `adaptive_learning` | 60 | 60 | 100% |
| `social_negotiation` | 70 | 70 | 100% |
| `curiosity_diversity` | 40 | 40 | 100% |
| `sustainability` | 30 | 30 | 100% |
| `evidence_trust` | 60 | 60 | 100% |
| `merchant_intelligence` | 40 | 40 | 100% |

