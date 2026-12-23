# Twiggy Genie 4.0–5.0 — Verified Feature Matrix

| Module | Flag | Core Path | Status |
| --- | --- | --- | --- |
| Global Cognitive Workspace (`GenieConscious`) | `ENABLE_GLOBAL_COGNITIVE_WORKSPACE` | `src/lib/cognitive/workspace/index.ts` | `VERIFIED` |
| Cognitive Event Bus (Durable Outbox) | `ENABLE_COGNITIVE_EVENT_BUS` | `src/lib/cognitive/event-bus/index.ts` | `VERIFIED` |
| Goal Manager (`GenieIntent`) | `ENABLE_GOAL_MANAGER` | `src/lib/cognitive/goals/index.ts` | `VERIFIED` |
| Selective Attention (`GenieAttention`) | `ENABLE_SELECTIVE_ATTENTION` | `src/lib/cognitive/attention/index.ts` | `VERIFIED` |
| Memory Consolidation (`GenieDream`) | `ENABLE_MEMORY_CONSOLIDATION` | `src/lib/cognitive/consolidation/index.ts` | `VERIFIED` |
| Active Knowledge Acquisition (`GenieCuriosity`) | `ENABLE_ACTIVE_LEARNING` | `src/lib/cognitive/curiosity/active.ts` | `VERIFIED` |
| Temporal Knowledge Graph & GraphRAG (`GenieGraph`) | `ENABLE_TEMPORAL_GRAPH_RAG` | `src/lib/cognitive/graph/index.ts` | `VERIFIED` |
| Causal Hypotheses (`GenieCausal`) | `ENABLE_CAUSAL_HYPOTHESES` | `src/lib/cognitive/causal/index.ts` | `VERIFIED` |
| Metacognition (`GenieMeta`) | `ENABLE_METACOGNITION` | `src/lib/cognitive/metacognition/index.ts` | `VERIFIED` |
| Hierarchical DAG Planning (`GenieStrategy`) | `ENABLE_HIERARCHICAL_PLANNING` | `src/lib/cognitive/planning/index.ts` | `VERIFIED` |
| Collaborative Agent Network (`GenieSwarm`, 16 agents) | `ENABLE_AGENT_SWARM` | `src/lib/cognitive/swarm/index.ts` | `VERIFIED` |
| Decision Digital Twin (`GenieTwin`) | `ENABLE_DECISION_DIGITAL_TWIN` | `src/lib/cognitive/digital-twin/index.ts` | `VERIFIED` |
| Controlled Policy Evolution (`GenieEvolution`) | `ENABLE_POLICY_EVOLUTION` | `src/lib/cognitive/evolution/index.ts` | `VERIFIED` |
| Federated Research Prototype (`GenieFederated`) | `ENABLE_FEDERATED_RESEARCH` *(false)* | `src/lib/cognitive/federated/index.ts` | `IMPLEMENTED` |
| Cognitive Immune System (`GenieImmune`) | `ENABLE_COGNITIVE_IMMUNE_SYSTEM` | `src/lib/security/immune-system.ts` | `VERIFIED` |
| Hash-Chain Integrity & Anomaly Detection | *(always on)* | `src/lib/security/integrity.ts`, `anomaly.ts` | `VERIFIED` |
| Student Budget (`GenieStudent`) | `ENABLE_STUDENT_MODE` | `src/lib/lifestyle/student/index.ts` | `VERIFIED` |
| Household Hub (`GenieFamily`) | `ENABLE_HOUSEHOLDS` | `src/lib/lifestyle/household/index.ts` | `VERIFIED` |
| Event Studio (`GenieHost`) | `ENABLE_EVENT_STUDIO` | `src/lib/lifestyle/events/index.ts` | `VERIFIED` |
| Culinary Passport (`GenieFoodPassport`) | `ENABLE_CULINARY_PASSPORT` | `src/lib/lifestyle/passport/index.ts` | `VERIFIED` |
| Guided Cooking Copilot (`GenieCook`) | `ENABLE_COOKING_COPILOT` | `src/lib/lifestyle/cooking/index.ts` | `VERIFIED` |
| Food Label Scanner (`GenieLabel`) | `ENABLE_LABEL_SCANNER` | `src/lib/lifestyle/label-scanner/index.ts` | `VERIFIED` |
| Disruption Assistance (`GenieEmergency`) | `ENABLE_DISRUPTION_ASSISTANCE` | `src/lib/lifestyle/disruption/index.ts` | `VERIFIED` |
| Surplus FoodShare Pilot (`GenieFoodShare`) | `ENABLE_FOOD_SHARE` | `src/lib/lifestyle/food-share/index.ts` | `VERIFIED` |
| PWA Shell & Offline Sync (`GenieEdge`) | `ENABLE_OFFLINE_MODE` | `src/lib/edge/offline/index.ts`, `public/sw.js` | `VERIFIED` |
| Separate RBAC Portals | *(server RBAC)* | `/merchant`, `/admin`, `/developer` | `IMPLEMENTED` |
