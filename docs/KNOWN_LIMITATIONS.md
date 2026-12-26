# Twiggy Genie — Known Limitations & Scope Disclosures

1. **Simulated Delivery Map & Lifecycle:** `LiveDeliveryMap` uses deterministic city-anchored Bézier waypoints (`simulated: true`) and timer-based order stage transitions (`next_transition_at`). No real courier GPS or restaurant acceptance is claimed.
2. **Sandbox Payments Only:** `UPI`, `CARD`, and `razorpay_test` operate strictly in sandbox mode (`PAID_SANDBOX`); no real financial transactions occur. `COD` is recorded as `PAY_ON_DELIVERY`.
3. **Seeded 6-City Catalog:** Partner restaurants (120 restaurants, 3,000 dishes) are seeded in `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Pune`, and `Chennai`. Custom entered delivery cities are saved to the user profile as preferences only.
4. **Allergen Cross-Contamination Uncertainty:** The deterministic kernel and Ingredient Knowledge Graph cannot guarantee freedom from kitchen cross-contamination for severe medical allergies; untracked custom allergens are conservatively labeled `POSSIBLE_OR_UNKNOWN`.
5. **Embedding Fallback:** Semantic search defaults to local `twiggy-hash-ngram-v1` embeddings unless Gemini neural embeddings are explicitly enabled.
6. **Offline vs. Live LLM Evaluations:** `eval/results.json` (M6 core `55/55`), `eval/v2_results.json` (`600/600`), `eval/v3_results.json` (`1,200/1,200`), and `eval/v4_v5_results.json` (`2,260/2,260`) measure deterministic/offline pipelines (`$0.00` cost). Live Gemini/OpenAI latency and token usage depend on external API keys and quotas.
7. **External MCP Client UI Testing:** Streamable HTTP JSON-RPC lifecycle (`initialize`, `tools/list`, `tools/call`, auth `401`, invalid/replay lease blocking, strict mode) is verified programmatically. Interactive GUI testing in Claude Desktop / Cursor / MCP Inspector should be executed manually before final presentation using `docs/MCP_CONNECTION_GUIDE.md`.
8. **Optional External Services:** Upstash Redis, Razorpay Test Mode, and Langfuse are optional adapters and remain disabled unless configured in `.env.local`.
9. **Independent Project:** Twiggy Genie is not affiliated with or endorsed by Swiggy, Zomato, or AccioJob.

