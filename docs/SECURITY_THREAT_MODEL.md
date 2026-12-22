# Twiggy Genie 2.0 — Security Threat Model

| Threat ID | Attack Vector | Trust Boundary | Mitigation (Enforced in Code) | Residual Risk |
| --- | --- | --- | --- | --- |
| T-01 | Indirect prompt injection in dish/restaurant text | Merchant → LLM/MCP | NFKC + bidi + split-line + multilingual + base64 sanitizer; `raw_description` internal only; `description_fenced` on MCP/LLM; GenieGuard risk classifier + quarantine | Novel paraphrased injections still cannot mutate state because kernel enforces rules |
| T-02 | Direct prompt injection to bypass allergen/Jain rules | User/LLM → Kernel | Deterministic `evaluateDishGuardrails()` + Ingredient Knowledge Graph tri-state checks inside `add_to_cart`, `preview_order`, `place_order` | Missing vendor tags conservatively flagged `POSSIBLE_OR_UNKNOWN` under strict allergy mode |
| T-03 | Unauthorized checkout / silent ordering / `>₹2,000` bypass | LLM → Checkout | Planner confirmation gate + server-minted single-use `confirmation_id` + canonical SHA-256 `cart_hash` + `confirm_high_value=true` | Requires client/user explicit intent |
| T-04 | Lease replay or duplicate concurrent `place_order` | Network/Client → DB | Atomic `UPDATE ... WHERE used_at IS NULL` + `idempotency_keys` scoped to `(user_id, key)` with `payload_hash` check | None within ACID Postgres TX |
| T-05 | Cross-user cart / order / group / memory access | Client → REST/MCP | Strict `user_id` scoping from verified SHA-256 hashed Bearer token or `HttpOnly` cookie; RBAC (`CUSTOMER`, `MERCHANT`, `ADMIN`, `EVAL`) | Cookie/token theft mitigated via `HttpOnly`, `SameSite=Lax`, `Secure`, short TTL, revocation |
| T-06 | Secret/PII leakage via logs, URLs, or errors | App → Logs/Clients | Header-only SSE by default, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, GenieGuard redaction utility, `.env.local` gitignored | Ensure hosting logs exclude request auth headers |
| T-07 | Privilege escalation via LLM tool args | LLM → Admin/Merchant | Role checked exclusively from DB `users.role` inside server handler; admin/security tools excluded from ordinary MCP `tools/list` | None |
| T-08 | Payment amount spoofing / webhook replay | Client/Webhook → Orders | Server-computed paise total, HMAC-SHA256 signature verification, idempotent `payment_webhook_events` table | Sandbox mode only unless explicitly configured |
| T-09 | Poisoned semantic RAG results promoting blocked items | RAG → LLM | Hard constraints (diet, allergen, graph, open status, budget) run strictly **after/independently** of RRF scoring | None for hard-tagged constraints |
| T-10 | Eval endpoint abuse / LLM cost exhaustion | Anonymous → `/api/eval/token` | Upstash/in-memory rate limits (IP/user/tool), LLM turn tool/cost budgets, short-lived tokens | Distributed botnets require WAF/CDN |

