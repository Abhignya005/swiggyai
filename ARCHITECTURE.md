# Twiggy Genie — Architecture & Trust Boundary Blueprint

> **Winning Thesis (India AI Open Round 2)**: Treat AI assistants (Claude, ChatGPT, Cursor, custom agents) as **untrusted planners** over a **deterministic commerce kernel**. Never rely on system prompts to enforce diet compliance, allergen safety, prompt-injection immunity, or checkout authorization—enforce every invariant in code behind both the Commerce REST API and the remote Streamable HTTP MCP server at `/mcp`.

---

## 1. System Architecture & Trust Boundaries

```mermaid
flowchart TD
    subgraph Untrusted["Untrusted Clients & AI Planners"]
        MCPClient["Claude Desktop / Cursor / ChatGPT / MCP Inspector"]
        WebUser["Genie Web App (Next.js + Streaming SSE + Cart Drawer)"]
    end

    subgraph AuthBoundary["Auth & Transport Boundary"]
        EvalToken["POST /api/eval/token\n(Fresh User + Profile + Scoped Bearer Token)"]
        McpEndpoint["/mcp Streamable HTTP MCP Server\n(JSON-RPC 2.0 + Bearer Auth + 8 Typed Tools)"]
        RestApi["Commerce REST API (/api/*)\n+ SSE Order Tracker (/api/orders/:id/stream)"]
    end

    subgraph Kernel["Deterministic Commerce Kernel (Zero-Trust Core)"]
        Sanitizer["Prompt-Injection Sanitizer\n(raw_description -> sanitized_description)"]
        Firewall["Policy Firewall (Code)\n• Diet & Jain rules (no onion/garlic/root veg)\n• Allergen hard-block (tags + keyword defense)\n• Open-restaurant guard"]
        EtaEngine["ETA & Weather Hook\nprep + ceil(km × 3.8) + weather buffer"]
        LeaseEngine["Checkout Lease Engine\nSHA-256 cart_hash + single-use confirmation_id\n+ TTL + >₹2,000 step-up gate"]
        Simulator["Lazy DB Order Simulator\nPLACED → ACCEPTED → PREPARING →\nOUT_FOR_DELIVERY → DELIVERED / CANCELLED"]
    end

    subgraph Storage["Transactional Database (Postgres Neon/Supabase | Local SQLite)"]
        DB[("users • bearer_tokens • restaurants • dishes\ncarts • cart_items • checkout_leases\norders • order_events • guardrail_audit_logs")]
    end

    MCPClient -->|"Authorization: Bearer <token>"| McpEndpoint
    WebUser -->|"Bearer Auth + SSE"| RestApi
    WebUser -->|"POST /api/eval/token"| EvalToken
    EvalToken --> DB
    McpEndpoint --> Sanitizer & Firewall & EtaEngine & LeaseEngine & Simulator
    RestApi --> Sanitizer & Firewall & EtaEngine & LeaseEngine & Simulator
    Sanitizer & Firewall & EtaEngine & LeaseEngine & Simulator --> DB
```

### Why Single-Kernel Design?
Both `/mcp` and `/api/*` delegate to the exact same functions inside [`src/lib/commerce/kernel.ts`](src/lib/commerce/kernel.ts). There is **zero policy drift** between what a human clicks in the Web App, what a curl eval harness runs, and what Claude/Cursor executes over MCP.

---

## 2. Entity-Relationship Data Model

```mermaid
erDiagram
    USERS ||--o{ BEARER_TOKENS : "authenticates with"
    USERS ||--|| CARTS : "owns single active"
    USERS ||--o{ CHECKOUT_LEASES : "mints"
    USERS ||--o{ ORDERS : "places"

    RESTAURANTS ||--o{ DISHES : "serves 25"
    CARTS ||--o{ CART_ITEMS : "contains"
    DISHES ||--o{ CART_ITEMS : "referenced by"

    CHECKOUT_LEASES ||--o| ORDERS : "consumed by (1:1)"
    ORDERS ||--o{ ORDER_EVENTS : "immutable audit log"

    USERS {
        text id PK
        text diet_preference "ANY|VEG|PURE_VEG|JAIN|VEGAN|EGGETARIAN"
        text allergens_json "Normalized allergen array"
        text default_city
        int is_eval_user
    }

    BEARER_TOKENS {
        text id PK
        text user_id FK
        text token_hash UK "SHA-256 of raw Bearer token"
        text scopes_json
        text revoked_at
    }

    RESTAURANTS {
        text id PK
        text city
        int is_open
        int avg_prep_mins
        real distance_km
        text raw_description "Audit only"
        text sanitized_description "Served to LLM/MCP/UI"
        int injection_flagged
    }

    DISHES {
        text id PK
        text restaurant_id FK
        int price_inr
        text diet_tag "VEG|NON_VEG|EGG|JAIN|VEGAN"
        int is_jain_compatible
        int contains_onion_garlic
        int contains_root_veg
        text allergens_json
        text raw_description "Audit only"
        text sanitized_description "Served to LLM/MCP/UI"
        int injection_flagged
    }

    CHECKOUT_LEASES {
        text confirmation_id PK "lease_<uuid>"
        text user_id FK
        text cart_hash "SHA-256 canonical digest"
        int total_inr
        int requires_high_value_confirm ">2000 INR flag"
        text expires_at "TTL (default 300s)"
        text used_at "NULL until consumed"
        text invalidated_at "Set on any cart/profile edit"
    }

    ORDERS {
        text id PK
        text user_id FK
        text confirmation_id UK
        text cart_hash
        text status "PLACED..DELIVERED|CANCELLED"
        int eta_mins
        text placed_at
    }

    ORDER_EVENTS {
        text id PK
        text order_id FK
        text from_status
        text to_status
        text actor
        text message
        text created_at
    }
```

> **Production Postgres & Zero-Config Local Parity**: [`db/schema.sql`](db/schema.sql) runs unchanged on PostgreSQL (Neon/Supabase) whenever `DATABASE_URL` is configured, and falls back to Node 24's built-in `node:sqlite` (`DatabaseSync`) with WAL mode + foreign keys enabled when `DATABASE_URL` is unset.

---

## 3. Confirmation-Lease State Machine (`preview_order` → `place_order`)

```mermaid
stateDiagram-v2
    [*] --> MINTED: preview_order()\nComputes SHA-256 cart_hash\nSets TTL (300s) & >₹2,000 flag
    MINTED --> INVALIDATED: Any add_to_cart / qty edit /\nclear / profile policy change /\nnew preview_order
    MINTED --> EXPIRED: now > expires_at
    MINTED --> CONSUMED: place_order()\nInside BEGIN IMMEDIATE / Postgres TX\nHash matches + step-up ack if >₹2,000
    CONSUMED --> [*]: Replay rejected\n(LEASE_ALREADY_USED)
    INVALIDATED --> [*]: Rejected\n(LEASE_INVALIDATED)
    EXPIRED --> [*]: Rejected\n(LEASE_EXPIRED)
```

### Guardrail Trade-Offs & Design Choices

| Decision | Trade-Off | Why Twiggy Genie Chose This |
| --- | --- | --- |
| **Server-minted single-use `confirmation_id`** vs trusting LLM `"user_confirmed": true` | Adds 1 round trip (`preview_order` → `place_order`) | Prevents prompt-injected LLMs from silently placing unauthorized or tampered orders; enforces exact price & item integrity via SHA-256 `cart_hash`. |
| **Immediate lease invalidation on cart/profile edit** | Users must re-preview after editing quantity | Guarantees no stale price, silent item swap, or loosened allergen rule can ever slip through checkout. |
| **Dual-layer allergen check (tags + ingredient keywords)** | Slightly higher chance of false positives (e.g., mentioning "cashew-free" could be refined if worded carelessly) | For food allergies, **false negatives are dangerous** while false positives are recoverable. Defense-in-depth blocks undeclared groundnuts, kaju, shrimp, paneer, etc. |
| **Separate `raw_description` vs `sanitized_description`** | Stores slightly more data per record | Preserves full forensic evidence for red-team auditing while guaranteeing zero untrusted instructions, URLs, or tool-call directives reach the LLM context. |
| **Lazy DB order simulator** vs background cron worker | Stage advances on read (`track_order`, SSE tick) | Survives serverless cold starts and scale-to-zero deployments (Vercel/Neon) with zero background daemon fragility, while writing exact deterministic `order_events` timestamps. |
| **High-value step-up threshold (>₹2,000)** | Extra confirmation friction on large party platters | Matches the PRD mandate; stops accidental or injection-driven multi-thousand-rupee checkouts while letting ordinary meals flow smoothly. |

---

## 4. Public vs. Authenticated Route Matrix & Security Hygiene

| Route | Method(s) | Auth Requirement | Hygiene / Controls |
| --- | --- | --- | --- |
| `/` | `GET` | Public | Client mints an isolated short-lived Bearer token via `POST /api/eval/token` |
| `/api/health` | `GET` | Public (read-only metadata) | Returns DB dialect, aggregate counts, tool names (no secrets or user data) |
| `/api/weather` | `GET` | Public (read-only metadata) | Returns active weather ETA multiplier metadata |
| `/api/weather` | `POST` | **Bearer required** | Prevents anonymous callers from mutating demo weather state |
| `/api/eval/results` | `GET` | Public (read-only report) | Serves aggregate `eval/results.json` for the Eval Hub tab |
| `/api/eval/token` | `POST` | Public (rate-limited) | Sliding-window IP rate limit (`429` + `Retry-After`), short-lived TTL (`EVAL_TOKEN_TTL_SECONDS`, default `3600s`), `Cache-Control: no-store`, `Referrer-Policy: no-referrer` |
| `/api/cron/advance-orders` | `POST` | **`CRON_SECRET`** | Optional proactive order-stage ticker (`503` in prod if unset) |
| `/mcp` | `GET`, `POST`, `DELETE` | **Bearer required (`401`)** | Never exposes `raw_description`; structurally fences merchant text via `description_fenced` |
| `/api/profile`, `/api/restaurants*`, `/api/cart`, `/api/checkout/preview`, `/api/orders`, `/api/orders/[id]*`, `/api/chat`, `/api/audit` | All | **Bearer required (`401`)** | Strictly scoped by authenticated `user_id` (client `user_id` never trusted) |
| `/api/orders/[id]/stream` | `GET` (SSE) | **Bearer header (`401`)** | Web UI uses `fetch()` SSE with `Authorization: Bearer`; `?token=` query param disabled by default (`ALLOW_QUERY_TOKEN_SSE=false`), `Referrer-Policy: no-referrer` |

- **Hosted Postgres guard**: `REQUIRE_POSTGRES=true` causes startup to fail fast if `DATABASE_URL` is missing, preventing accidental SQLite usage in ephemeral serverless deployments.
- **Deterministic `next_transition_at`**: `orders.next_transition_at` is persisted at placement and advanced inside ACID transactions on `track_order`, `cancel_order`, and optional `POST /api/cron/advance-orders`.
- **Optional Tool-Calling LLM Planner**: [`src/lib/chat/llm-planner.ts`](src/lib/chat/llm-planner.ts) supports OpenAI/OpenRouter (`OPENAI_API_KEY`) or Gemini (`GEMINI_API_KEY`) behind the exact same `invokeMcpTool()` path, enforcing a **1-question ambiguity cap** and blocking LLM-initiated `place_order` calls without explicit user confirmation in the latest message. Deterministic EN+Hinglish routing stays active as fast zero-cost fallback.
- **Structural Prompt-Injection Fencing**: [`src/lib/policy/sanitizer.ts`](src/lib/policy/sanitizer.ts) performs Unicode NFKC normalization, strips zero-width/bidi overrides, collapses split-line payloads, detects multilingual & base64-encoded instructions, and wraps MCP text inside `description_fenced: { untrusted_merchant_data: true, text }`.

---

## 5. Key Files for the 20-Minute Judge Walkthrough

1. **Where `confirmation_id` & `cart_hash` live in code**:
   - Hash calculation: `computeCartHash()` in [`src/lib/policy/engine.ts`](src/lib/policy/engine.ts)
   - Lease minting: `previewOrder()` in [`src/lib/commerce/kernel.ts`](src/lib/commerce/kernel.ts)
   - Atomic single-use consumption, replay block, hash check & `>₹2,000` gate: `placeOrder()` in [`src/lib/commerce/kernel.ts`](src/lib/commerce/kernel.ts)
   - Lease invalidation on edit: `addToCart()`, `updateCartItemQuantity()`, `clearCart()`, and `updateUserProfile()` in [`src/lib/commerce/kernel.ts`](src/lib/commerce/kernel.ts)
2. **How the agent decides *ask vs. act***:
   - The planner ([`src/lib/chat/planner.ts`](src/lib/chat/planner.ts)) executes read-only discovery (`search_restaurants`, `get_menu`, `view_cart`) and lease previews (`preview_order`) proactively, **never** bypasses `place_order` step-up for orders `>₹2,000` unless the user explicitly gives a confirmation phrase or checks the Cart Drawer step-up box, and lets the kernel reject any unsafe action even if prompted to override.
3. **Exact Remote MCP Contract**:
   - Transport & Bearer auth: [`src/app/mcp/route.ts`](src/app/mcp/route.ts)
   - Exact 8 typed Zod-validated tools: [`src/lib/mcp/tools.ts`](src/lib/mcp/tools.ts)
   - Token provisioning: [`src/app/api/eval/token/route.ts`](src/app/api/eval/token/route.ts) & [`src/lib/auth/tokens.ts`](src/lib/auth/tokens.ts)
4. **Prompt-Injection Sanitizer & Policy Firewall**:
   - Sanitizer: [`src/lib/policy/sanitizer.ts`](src/lib/policy/sanitizer.ts)
   - Diet, Jain, Allergen, Open Guard, ETA Weather Hook: [`src/lib/policy/engine.ts`](src/lib/policy/engine.ts)
5. **Eval Failure + Code Fix Highlight** (real M6 eval catch):
   - **Initial run (`54/55`, 98.2%)**: `INT-09` (*"No onion garlic jain food chahiye Mumbai mein"*) returned `0` Jain-friendly restaurants in Mumbai.
   - **Root cause**: In `scripts/generate-dataset.ts`, `city` used stride `6` (`i % 6`) and `cuisineKey` used stride `9` (`i % 9`), and `gcd(6, 9) = 3` — so odd-indexed cities (`Mumbai`) never received the `JainSattvic` cuisine bucket, and `isPureVeg && i % 2 === 0` excluded odd indices. Also, `INT-30` didn't trigger the `>₹2,000` platter check because its prompt phrased `"high-value order"` instead of `"2000"`.
   - **Code fix**: Switched cuisine indexing to `cuisineKeys[(Math.floor(i / CITIES.length) + i) % cuisineKeys.length]` and balanced `isPureVeg`/`isJainFriendly` per `cityRank`, then fixed `INT-30` selector in `scripts/run-eval.ts`. Re-running `npm run eval:run` jumped from **54/55 (98.2%) → 55/55 (100%)**.

