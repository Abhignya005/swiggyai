# Twiggy Genie 4.0–5.0 — Threat Model (GenieImmune)

| Threat | Defense |
| --- | --- |
| Persistent Memory / Graph Poisoning | Provenance checks, risk classification, fenced retrieval, quarantining, hash-chain integrity verification. |
| Agent-to-Agent Prompt Injection / Privilege Escalation | Explicit capability registry (`checkAgentCapability`), bounded rounds, zero self-delegation, schema-validated typed proposals. |
| Cross-User / Cross-Household / Cross-Event Leakage | Strict `user_id`, `household_members`, and `event_guests` authorization on every API/DB call. |
| Offline Stale Checkout | Service worker & sync queue strictly reject commerce mutations offline (`OFFLINE_CHECKOUT_FORBIDDEN`) and require live server revalidation. |
| Learning Policy / Federated Poisoning | `GenieEvolution` requires explicit approval + baseline comparison + rollback; `GenieFederated` applies L2 norm clipping & remains disabled by default. |
| Unauthorized Surplus Food Reservation | `GenieFoodShare` requires authorized `MERCHANT`/`ADMIN`/partner roles, expiration checks, and transactional quantity locking. |
| Tampered Audit Logs | SHA-256 content hashes and previous-hash chaining (`verifyAuditHashChain`). Documented limitation: DB-level hash chains detect accidental/naive mutation but are not hardware-immutable WORM storage. |
| Public Demo Escalation | `/api/eval/token` strictly mints `EVAL` role; `/merchant`, `/admin`, `/developer` enforce server-side RBAC. |
