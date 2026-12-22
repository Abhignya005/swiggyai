# Twiggy Genie 2.0 — Feature Matrix

| Feature Area | Feature Flag / Env | Storage Tables | Backend / Kernel | MCP Tool | UI Surface | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Persistent Auth, Cookies & Renewal | *(always on)* | `users`, `bearer_tokens` | `src/lib/auth/*` | Bearer preserved | Session controls | `IN PROGRESS` |
| Order Idempotency Keys | *(always on)* | `idempotency_keys` | `kernel.ts` | `place_order` (`idempotency_key`) | Cart Checkout | `IN PROGRESS` |
| RBAC (`CUSTOMER/MERCHANT/ADMIN/EVAL`) | *(always on)* | `users.role` | `src/lib/auth/rbac.ts` | Role-filtered | Role-gated tabs | `IN PROGRESS` |
| Hybrid RAG (`pgvector` + FTS + RRF) | `FEATURE_RAG=true` | `embeddings` | `src/lib/rag/*` | `semantic_search_food` | Discovery & Search | `NOT STARTED` |
| Multi-Agent Orchestrator | *(always on)* | `request_traces` | `src/lib/agents/orchestrator.ts` | Orchestrates tools | Genie Chat trace | `NOT STARTED` |
| Group Ordering | `FEATURE_GROUPS=true` | `order_groups`, `group_members`, `group_items` | `src/lib/commerce/groups.ts` | `create/join/optimize/preview_group_order` | Group Order tab | `NOT STARTED` |
| Budget Optimizer (Paise DP/Greedy) | *(always on)* | uses `dishes` | `src/lib/commerce/budget-optimizer.ts` | `optimize_meal_budget` | Budget Planner | `NOT STARTED` |
| Personalization & Memory | `FEATURE_MEMORY=true` | `user_preferences`, `dish_feedback` | `src/lib/commerce/preferences.ts` | `manage_user_preferences` | Memory Dashboard | `NOT STARTED` |
| Ingredient Knowledge Graph | *(always on)* | `ingredients`, `ingredient_aliases`, `ingredient_allergens`, `dish_ingredients` | `src/lib/policy/ingredient-graph.ts` | Integrated in firewall | Dish Ingredient View | `NOT STARTED` |
| GenieGuard AI Security | *(always on)* | `security_events`, `content_quarantine` | `src/lib/security/genieguard.ts` | Protects all | Admin Security Tab | `NOT STARTED` |
| Explainable AI | *(always on)* | computed from real features | `src/lib/commerce/explainer.ts` | `explain_recommendation` | Cards + Chat | `NOT STARTED` |
| Multilingual (EN/HI/Hinglish/TE/Te-EN) + Voice | `FEATURE_VOICE=true` | — | `src/lib/i18n/multilingual.ts` | Chat + Search | Mic button + Lang | `NOT STARTED` |
| Predictive ETA ML Pipeline | `FEATURE_ML_ETA=true` | `delivery_history`, `ml_models` | `src/lib/ml/eta-predictor.ts` | `estimate_delivery_time` | ETA breakdown | `NOT STARTED` |
| Food Substitution Engine | *(always on)* | uses `dishes`, `embeddings` | `src/lib/commerce/substitutes.ts` | `find_food_substitutes` | Cart/Dish Substitute | `NOT STARTED` |
| Nutrition Meal Planning | *(always on)* | `dish_nutrition` | `src/lib/commerce/nutrition.ts` | `get_nutrition_information` | Dish + Planner | `NOT STARTED` |
| Spending Analytics | *(always on)* | `orders`, `user_budgets` | `src/lib/commerce/analytics.ts` | `get_spending_summary` | Analytics Tab | `NOT STARTED` |
| Proactive Notifications | `FEATURE_NOTIFICATIONS=true` | `notification_subscriptions`, `notifications` | `src/lib/commerce/notifications.ts` | `manage_notification_preferences` | Notification Bell | `NOT STARTED` |
| Payment Sandbox (Razorpay Test / Mock) | `PAYMENT_PROVIDER=mock` | `payments`, `payment_webhook_events` | `src/lib/payments/provider.ts` | Checkout status | Checkout Payment | `NOT STARTED` |
| Merchant Dashboard | *(RBAC: MERCHANT/ADMIN)* | `restaurants`, `dishes`, `content_quarantine` | `src/app/api/merchant/*` | N/A | Merchant Tab | `NOT STARTED` |
| Observability & Cost Ledger | *(always on)* | `request_traces` | `src/lib/observability/telemetry.ts` | All MCP calls traced | Admin Ops Tab | `NOT STARTED` |

