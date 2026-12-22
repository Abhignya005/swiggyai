# Twiggy Genie 3.0 — Cognitive Architecture

```mermaid
flowchart TD
    User["User / Browser / External MCP"] --> Auth["Auth, RBAC & Consent Gate"]
    Auth --> Exec["Cognitive Executive (src/lib/cognitive/core/executive.ts)"]

    subgraph Perception["Perception & Context"]
        Sense["GenieSense (Context Fusion)"]
        Mood["Expressed Mood Companion"]
        Vision["GenieVision (Image / Menu / Label / Receipt)"]
        Attn["Attention & Working Memory"]
    end

    subgraph Memory["Cognitive Memory"]
        Mind["GenieMind (Digital Taste Twin)"]
        Mem["6-Type Memory Palace\n(Semantic, Episodic, Procedural,\nWorking, Negative, Prospective)"]
    end

    subgraph Reasoning["Deliberation, Simulation & Trust"]
        Council["GenieCouncil (9 Specialized Agents)"]
        Imagine["GenieImagine (Read-Only Counterfactuals)"]
        Reflect["GenieReflect (Planner-Critic-Verifier)"]
        Trust["GenieTrust (Evidence & Provenance)"]
    end

    subgraph Lifestyle["Lifestyle, Social & Ecosystem"]
        Pantry["GeniePantry & Recipes"]
        Life["GenieLife (Daily/Weekly Plans)"]
        Eco["GenieEco (Portions & Waste)"]
        Learn["GenieLearn (Feedback & Decay)"]
        Predict["GeniePredict (Routines)"]
        Discover["GenieDiscover (MMR Curiosity)"]
        Debate["GenieDebate (Fairness & Voting)"]
        Rescue["GenieRescue (Recovery Engine)"]
        World["GenieWorld (Cohort Merchant Intel)"]
    end

    subgraph Authority["Zero-Trust Authority (Unchanged)"]
        GG["GenieGuard 3.0 (Untrusted Data Fence & Quarantine)"]
        Kernel["Deterministic Commerce Kernel\n(Diet/Jain • Allergen Graph • Leases • Idempotency)"]
    end

    Exec --> Perception & Memory & Reasoning & Lifestyle
    Reasoning --> GG --> Kernel
```

## Architectural Guarantees
1. **Cognitive Modules Never Mutate Orders Directly**: All cart, checkout, payment, and order mutations pass through `src/lib/commerce/kernel.ts`.
2. **Hard Constraints > Soft Preferences**: Diet, Jain, and allergen/graph checks execute deterministically before ranking and cannot be relaxed by Taste Twin, GenieLearn, GenieImagine, or GenieCouncil.
3. **User Isolation & Consent**: Every cognitive table is keyed by `user_id`, checked against `user_consent_settings`, and supports export/reset/deletion.

