# Twiggy Genie 4.0–5.0 — Cognitive Food Operating System Architecture

```mermaid
flowchart TD
    User["Customer / Student / Family / Host"] --> Web["Customer Glassmorphism App (6 Tabs + PWA)"]
    Staff["Merchant / Admin / Developer / Partner"] --> Portals["RBAC Portals (/merchant, /admin, /developer)"]
    MCPClient["External MCP Clients"] --> MCP["/mcp Streamable HTTP"]

    Web & Portals & MCP --> Auth["Auth, RBAC & Policy-as-Code"]
    Auth --> GW["GlobalCognitiveWorkspace (GenieConscious)"]

    subgraph CogOS["Unified Cognitive OS"]
        Bus["Cognitive Event Bus (Durable Outbox)"]
        Intent["GenieIntent (Goal Hierarchy)"]
        Attn["GenieAttention (Compression & Scoring)"]
        Dream["GenieDream (Consolidation)"]
        Cur["GenieCuriosity (Active Questions)"]
        Graph["GenieGraph (Temporal GraphRAG)"]
        Causal["GenieCausal (Hypotheses)"]
        Meta["GenieMeta (Metacognition)"]
        Strat["GenieStrategy (DAG Planner)"]
        Swarm["GenieSwarm (16 Bounded Agents)"]
        Twin["GenieTwin (Multi-Period Sim)"]
        Evo["GenieEvolution (Versioned Policies)"]
        Fed["GenieFederated (Disabled Research Sim)"]
    end

    subgraph Life["V5 Lifestyle & Ecosystem"]
        Student["GenieStudent"]
        Family["GenieFamily"]
        Host["GenieHost (Events)"]
        Pass["GenieFoodPassport"]
        Cook["GenieCook (Timers/Steps)"]
        Label["GenieLabel (Scanner)"]
        Share["GenieFoodShare (Pilot)"]
        Emerg["GenieEmergency (Disruptions)"]
        Edge["GenieEdge (PWA / Offline Sync)"]
    end

    subgraph Security["Zero-Trust Authority"]
        Immune["GenieImmune • Capabilities • Integrity Chain • Anomaly"]
        Kernel["Deterministic Commerce Kernel (Unchanged)"]
    end

    GW --> Bus & Intent & Attn & Dream & Cur & Graph & Causal & Meta & Strat & Swarm & Twin & Evo & Fed
    GW --> Life
    CogOS & Life --> Immune --> Kernel
```

**Lifecycle:** `Perceive → Attend → Remember → Understand → Plan → Imagine → Verify → Protect → Execute → Learn → Adapt`
