# Twiggy Genie — Competition Submission Brief

> **Twiggy Genie — A Zero-Trust, MCP-Enabled Agentic Food Commerce Platform.**  
> **Understand naturally. Decide intelligently. Order securely.**

---

## 50-Word Summary
Twiggy Genie is a zero-trust, MCP-enabled agentic food commerce platform. Users discover, compare, and order meals via natural conversation, voice, or external AI clients like Claude and Cursor—while a deterministic commerce kernel enforces diet, Jain, allergen, budget, prompt-injection, confirmation-lease, and checkout rules strictly in code.

## 150-Word Project Description
AI food-ordering assistants fail dangerously when prompts alone guard allergies, prices, or checkout confirmations. Twiggy Genie solves this with a zero-trust architecture: every AI planner (Gemini, OpenAI/OpenRouter, or deterministic multilingual fallback) and every merchant description is treated as untrusted. All reads and mutations flow through the same Zod-validated `invokeMcpTool()` boundary into a central deterministic commerce kernel backed by Neon PostgreSQL (with SQLite dev fallback).

The platform exposes all 8 required Streamable HTTP MCP tools at `/mcp` (plus 42 extended V2–V5 tools; strict 8-tool mode available via `MCP_LEGACY_STRICT=true`), a Swiggy/Zomato-style unified web app, interactive Smart Recommendation Cards with `Why Genie chose this` decision evidence, deterministic quantity edits (`SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, `REMOVE`), a 6-scenario Experience Genie demo mode, a live GenieGuard Security Lab, simulated live delivery tracking with required cancellation reasons, and sandbox UPI/COD/Card checkout.

## Problem Statement
1. **Unreliable AI ordering:** LLM planners can confuse `"make it two"` (`SET=2`) with adding two more items (`+2`), hallucinate prices, or skip user confirmation.
2. **Unsafe dietary & allergen handling:** Prompt-only instructions cannot guarantee hard blocks on peanuts, dairy, onion/garlic (Jain), or closed restaurants.
3. **Indirect prompt injection:** Malicious restaurant or dish text can try to override agent rules, spoof prices, or trigger unauthorized orders.
4. **Checkout & replay risk:** Without server-side cart hashes and single-use leases, stale confirmations or retries can create duplicate or wrong-price orders.

## Solution & Key Differentiators
- **Deterministic Commerce Kernel (`src/lib/commerce/kernel.ts`):** Final authority for diet, Jain, vegan, allergen tags, custom free-text allergens, negation-safe keywords, Ingredient Knowledge Graph checks, closed-restaurant blocking, and transactional checkout.
- **Fixed Conversational Quantity Engine (`src/lib/chat/quantity.ts`):** Intercepts `SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, and `REMOVE` deterministically **before** LLM tool calling, resolving cart targets safely and asking 1 concise clarification when ambiguous.
- **Interactive Smart Recommendation Cards (`src/lib/chat/recommendations.ts`):** Server-verified cards generated from live DB records (never parsed from LLM prose), supporting 6 ranking modes (`Balanced`, `Lowest Total`, `Fastest ETA`, `Top Rated`, `Variety`, `My Match`), side-by-side comparison (2–3 items), and expandable `Why Genie chose this` evidence (`VERIFIED`, `ESTIMATED`, `UNKNOWN`).
- **One-Click Experience Genie Demo & Live Security Lab:** 6 interactive scenarios plus an isolated 8-assertion GenieGuard adversarial suite (zero admin privileges required) and a live read-only Project Evidence dashboard (`/api/evidence`).
- **Unified Remote MCP Contract (`/mcp`):** Same kernel powers both the web chat and external MCP clients with identical Bearer token isolation.

## Expected Judge Questions & Concise Answers
1. **Why does `confirmation_id` live in code instead of the prompt?**  
   Because LLMs are probabilistic and can hallucinate, skip confirmation, or be hijacked by prompt injection. Binding a single-use, TTL-bound `confirmation_id` to a canonical SHA-256 `cart_hash` inside a DB transaction guarantees `place_order` can never run on an unreviewed, modified, or replayed cart.
2. **How does Genie decide when to ask vs. act?**  
   Deterministic guards handle unambiguous cart mutations (`make it two` → `SET 2`) and read-only discovery immediately. When multiple cart items could match or a prompt lacks any cuisine/budget clue, Genie asks at most **1 concise clarifying question**. Ordering always stops for explicit preview + user confirmation (`>₹2,000` requires extra step-up approval).
3. **Name one real failure you found and fixed.**  
   In live Gemini testing, saying `"make it two"` caused the model to invoke `add_to_cart(quantity: 2)` on a cart holding 1 item, resulting in **3** instead of **2**. We built a typed deterministic quantity engine (`SET`, `INCREMENT`, `DECREMENT`, `MULTIPLY`, `REMOVE`) that runs before LLM tool calling and verified all ops in `scripts/test-competition.ts`.
4. **What is real vs. simulated?**  
   Real: Neon PostgreSQL persistence, auth/RBAC, allergen/diet firewall, sanitizer/fencing, checkout lease atomicity, replay/IDOR blocking, `/mcp` Streamable HTTP, API/REST/SSE streams, and evaluation assertions. Simulated/sandbox: delivery map coordinates (`simulated: true`), order stage timer, online payment settlement (`PAID_SANDBOX`), and 6-city seeded catalog.

*(Note: Twiggy Genie is an independent educational/competition project and has no affiliation with Swiggy, Zomato, or AccioJob.)*

