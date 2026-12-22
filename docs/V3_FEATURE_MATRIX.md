# Twiggy Genie 3.0 — Feature Matrix

| Module / Capability | Feature Flag | Core Files | Status |
| --- | --- | --- | --- |
| Cognitive Executive, Attention & Working Memory | `ENABLE_COGNITIVE_CORE` | `src/lib/cognitive/core/*` | `VERIFIED` |
| GenieMind (Digital Taste Twin) | `ENABLE_TASTE_TWIN` | `src/lib/cognitive/taste-twin/*` | `VERIFIED` |
| 6-Type Cognitive Memory Palace | `ENABLE_EPISODIC_MEMORY` | `src/lib/cognitive/memory/*` | `VERIFIED` |
| GenieSense (Context Fusion) & Mood Companion | `ENABLE_CONTEXT_ENGINE`, `ENABLE_MOOD_AWARENESS` | `src/lib/cognitive/context/*` | `VERIFIED` |
| GenieVision (Multimodal Food/Menu/Label/Receipt) | `ENABLE_GENIE_VISION` | `src/lib/cognitive/perception/vision.ts` | `VERIFIED` |
| GenieImagine (Read-Only What-If Simulation) | `ENABLE_COUNTERFACTUAL_SIMULATION` | `src/lib/cognitive/imagination/*` | `VERIFIED` |
| GenieCouncil (9-Agent Deliberation) | `ENABLE_GENIE_COUNCIL` | `src/lib/cognitive/reasoning/council.ts` | `VERIFIED` |
| GenieReflect (Planner–Critic–Verifier) | `ENABLE_GENIE_REFLECTION` | `src/lib/cognitive/reflection/*` | `VERIFIED` |
| GenieTrust (Evidence & Provenance) | `ENABLE_COGNITIVE_CORE` | `src/lib/cognitive/trust/*` | `VERIFIED` |
| GeniePantry & Recipe KB | `ENABLE_PANTRY` | `src/lib/cognitive/pantry/*` | `VERIFIED` |
| GenieLife (Daily/Weekly Meal Studio) | `ENABLE_WEEKLY_PLANNING` | `src/lib/cognitive/lifestyle/*` | `VERIFIED` |
| GenieEco (Portion & Waste Intelligence) | `ENABLE_SUSTAINABILITY` | `src/lib/cognitive/sustainability/*` | `VERIFIED` |
| GenieLearn (Continuous Preference Learning) | `ENABLE_ADAPTIVE_LEARNING` | `src/lib/cognitive/learning/*` | `VERIFIED` |
| GeniePredict (Routine Recognition) | `ENABLE_ROUTINE_PREDICTION` | `src/lib/cognitive/anticipation/*` | `VERIFIED` |
| GenieDiscover (MMR Curiosity Engine) | `ENABLE_CURIOSITY_ENGINE` | `src/lib/cognitive/curiosity/*` | `VERIFIED` |
| GenieDebate (Social Group Negotiation) | `ENABLE_GROUP_NEGOTIATION` | `src/lib/cognitive/negotiation/*` | `VERIFIED` |
| GenieRescue (Event-Driven Recovery) | `ENABLE_COGNITIVE_CORE` | `src/lib/cognitive/recovery/*` | `VERIFIED` |
| GenieWorld (Merchant Demand & Search Gaps) | `ENABLE_MERCHANT_INTELLIGENCE` | `src/lib/cognitive/merchant-intelligence/*` | `VERIFIED` |
| Neural Embedding Provider Abstraction | `ENABLE_NEURAL_EMBEDDINGS` | `src/lib/rag/hybrid.ts` | `IMPLEMENTED` |
