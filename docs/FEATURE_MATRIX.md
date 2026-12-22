# Twiggy Genie 2.0 — Feature Matrix (Verified)

| Feature Area | Feature Flag / Env | Storage Tables | Backend / Kernel | MCP Tool | UI Surface | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Persistent Auth, Cookies & Renewal | *(always on)* | `users`, `bearer_tokens` | `src/lib/auth/*` | Bearer preserved | Session controls | `VERIFIED` |
| Order Idempotency Keys | *(always on)* | `idempotency_keys` | `kernel.ts` | `place_order` (`idempotency_key`) | Cart Checkout | `VERIFIED` |
| RBAC (`CUSTOMER/MERCHANT/ADMIN/EVAL`) | *(always on)* | `users.role` | `src/lib/auth/rbac.ts` | Role-filtered | Role-gated tabs | `VERIFIED` |
| Hybrid RAG (`pgvector` + FTS + RRF) | `RAG_EMBEDDING_PROVIDER` | `embeddings` | `src/lib/rag/*` | `semantic_search_food` | Meal & Group / Discovery | `VERIFIED` |
| Multi-Agent Orchestrator | *(always on)* | `request_traces` | `src/lib/agents/orchestrator.ts` | Orchestrates tools | Genie Chat trace | `IMPLEMENTED` |
| Group Ordering | *(always on)* | `order_groups`, `group_members`, `group_items` | `src/lib/commerce/groups.ts` | `create/join/optimize_group_order` | Meal & Group tab | `IMPLEMENTED` |
| Budget Optimizer (Paise DP/Greedy) | *(always on)* | uses `dishes` | `src/lib/commerce/budget-optimizer.ts` | `optimize_meal_budget` | Meal & Group tab | `VERIFIED` |
| Personalization & Memory | *(always on)* | `user_preferences`, `dish_feedback` | `src/lib/commerce/preferences.ts` | `manage_user_preferences` | Analytics & Memory tab | `IMPLEMENTED` |
| Ingredient Knowledge Graph | *(always on)* | `ingredients`, `ingredient_aliases`, `ingredient_allergen_edges`, `dish_ingredients` | `src/lib/policy/ingredient-graph.ts` | Integrated in firewall | Dish Graph modal | `VERIFIED` |
| GenieGuard AI Security | *(always on)* | `security_events`, `content_quarantine` | `src/lib/security/genieguard.ts` | Protects all | Ops & GenieGuard tab | `VERIFIED` |
| Explainable AI | *(always on)* | computed from real features | `src/lib/commerce/explainer.ts` | `explain_recommendation` | Cards + Chat | `IMPLEMENTED` |
| Multilingual (EN/HI/Hinglish/TE/Te-EN) + Voice | *(always on)* | — | `src/lib/i18n/multilingual.ts` | Chat + Search | Mic button + Lang | `VERIFIED` |
| Predictive ETA ML Pipeline | *(always on)* | `delivery_history`, `ml_models` | `src/lib/ml/eta-predictor.ts` | `estimate_delivery_time` | ETA breakdown | `VERIFIED` |
| Food Substitution Engine | *(always on)* | uses `dishes`, `embeddings` | `src/lib/commerce/substitutes.ts` | `find_food_substitutes` | Dish Details modal | `IMPLEMENTED` |
| Nutrition Meal Planning | *(always on)* | `dish_nutrition` | `src/lib/commerce/nutrition.ts` | `get_nutrition_information` | Dish Details modal | `IMPLEMENTED` |
| Spending Analytics | *(always on)* | `orders`, `users.monthly_budget_inr` | `src/lib/commerce/analytics.ts` | `get_spending_summary` | Analytics & Memory tab | `IMPLEMENTED` |
| Proactive Notifications | *(always on)* | `notification_subscriptions`, `notifications` | `src/lib/commerce/notifications.ts` | `manage_notification_preferences` | Analytics & Memory tab | `IMPLEMENTED` |
| Payment Sandbox (Razorpay Test / Mock) | `PAYMENT_PROVIDER=mock` | `payments`, `payment_webhook_events` | `src/lib/payments/provider.ts` | Checkout status | Cart Checkout | `VERIFIED` |
| Merchant Dashboard | *(RBAC: MERCHANT/ADMIN)* | `restaurants`, `dishes`, `content_quarantine` | `src/app/api/merchant/*` | N/A | Ops & GenieGuard tab | `IMPLEMENTED` |
| Observability & Cost Ledger | *(always on)* | `request_traces` | `src/lib/observability/telemetry.ts` | All MCP calls traced | Ops & GenieGuard tab | `VERIFIED` |
