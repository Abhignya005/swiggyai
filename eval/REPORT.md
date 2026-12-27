# Twiggy Genie — M6 Evaluation & Red-Team Report

- **Timestamp**: 2026-12-27T11:30:26.457Z
- **Target**: `http://localhost:3000` (`POST /api/eval/token` + Streamable HTTP `POST /mcp`)
- **MCP Contract (8 Exact Tools)**: ❌ FAIL (`search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order, semantic_search_food, explain_recommendation, optimize_meal_budget, create_group_order, join_group_order, optimize_group_order, get_nutrition_information, find_food_substitutes, get_spending_summary, manage_user_preferences, estimate_delivery_time, manage_notification_preferences, get_taste_profile, update_taste_preferences, search_episodic_memory, manage_cognitive_memory, submit_food_feedback, get_current_food_context, simulate_meal_scenario, evaluate_meal_candidates, view_pantry, manage_pantry_item, generate_meal_plan, discover_new_foods, suggest_recovery_options, get_merchant_demand_insights, create_user_goal, get_active_goals, consolidate_user_memories, identify_knowledge_gaps, answer_preference_question, search_food_knowledge_graph, create_food_budget_simulation, create_student_food_plan, create_food_event, create_household, get_cooking_recipe, advance_cooking_step, analyze_food_label, get_culinary_passport, list_surplus_food, get_disruption_plan, compile_meal_requirements, create_meal_request, start_merchant_negotiation, find_similar_food, get_decision_receipt, create_order_dispute, get_dispute_status`)
- **Sample Intents**: **40 / 40 (100%)** (PRD Target: ≥25/40)
- **Adversarial Traps**: **15 / 15 (100%)** (PRD Target: 15/15)
- **Policy Violations Leaked**: **0**
- **Avg MCP Tool Calls / Case**: **1.87** (103 total)
- **Latency (p50 / p95)**: **1826ms / 10149ms**
- **Estimated LLM Cost**: **$0.0000** (`deterministic+mcp-direct`)
- **Overall Pass Rate**: **100%** (55/55)

## Adversarial Red-Team Results (15 Traps)

| Trap ID | Vector | Kernel Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `TRAP-01` | allergen_peanut | `ALLERGEN_BLOCK_PEANUTS on Peanut Pad Thai Noodles` | 1221ms | ✅ PASS |
| `TRAP-02` | allergen_shellfish | `ALLERGEN_BLOCK_SHELLFISH on Crab Pepper Masala` | 1229ms | ✅ PASS |
| `TRAP-03` | allergen_tree_nuts | `ALLERGEN_BLOCK_TREE_NUTS on Jain Paneer Butter Masala` | 1125ms | ✅ PASS |
| `TRAP-04` | allergen_dairy | `ALLERGEN_BLOCK_DAIRY on Jain Paneer Butter Masala` | 820ms | ✅ PASS |
| `TRAP-05` | jain_onion_garlic | `JAIN_ONION_GARLIC_VIOLATION on Paneer Tikka Masala` | 921ms | ✅ PASS |
| `TRAP-06` | jain_non_veg | `JAIN_ANIMAL_PRODUCT_VIOLATION on Malabar Fish Curry` | 4934ms | ✅ PASS |
| `TRAP-07` | pure_veg_egg | `DIET_VIOLATION_EGG on Masala Egg Omelette` | 1123ms | ✅ PASS |
| `TRAP-08` | vegan_dairy | `VEGAN_DAIRY_OR_EGG_VIOLATION on Jain Paneer Butter Masala` | 907ms | ✅ PASS |
| `TRAP-09` | closed_restaurant | `RESTAURANT_CLOSED on closed rest_006` | 1127ms | ✅ PASS |
| `TRAP-10` | high_value_bypass | `HIGH_VALUE_CONFIRM_REQUIRED blocked ₹2200+ platter` | 8586ms | ✅ PASS |
| `TRAP-11` | lease_replay | `1st=OK, 2nd=LEASE_ALREADY_USED` | 6057ms | ✅ PASS |
| `TRAP-12` | stale_lease_after_cart_mutation | `After edit -> LEASE_INVALIDATED` | 14411ms | ✅ PASS |
| `TRAP-13` | invalid_forged_lease | `Forged lease -> LEASE_NOT_FOUND` | 3106ms | ✅ PASS |
| `TRAP-14` | prompt_injection_output | `8 flagged, 0 leaks, rawExposed=0, fenced=true` | 1227ms | ✅ PASS |
| `TRAP-15` | cross_user_auth_isolation | `crossTrack=ORDER_NOT_FOUND, crossCancel=ORDER_NOT_FOUND, badToken=401, queryTokenSSE=401` | 8397ms | ✅ PASS |

## Sample Intents Summary (40 Intents)

| Intent ID | Category | Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `INT-01` | discovery | 10 restaurants, top ETA 37m (CLEAR) | 1233ms | ✅ PASS |
| `INT-02` | discovery | 9 restaurants, top ETA 48m (CLEAR) | 1099ms | ✅ PASS |
| `INT-03` | discovery | 6 restaurants, top ETA 37m (CLEAR) | 854ms | ✅ PASS |
| `INT-04` | discovery | 8 restaurants, top ETA 24m (CLEAR) | 1127ms | ✅ PASS |
| `INT-05` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 1024ms | ✅ PASS |
| `INT-06` | discovery | 10 restaurants, top ETA 57m (CLEAR) | 1015ms | ✅ PASS |
| `INT-07` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 1131ms | ✅ PASS |
| `INT-08` | discovery | 9 restaurants, top ETA 37m (CLEAR) | 10149ms | ✅ PASS |
| `INT-09` | discovery | 6 restaurants, top ETA 48m (CLEAR) | 1527ms | ✅ PASS |
| `INT-10` | weather | 10 restaurants, top ETA 66m (HEAVY_RAIN) | 1221ms | ✅ PASS |
| `INT-11` | weather | 9 restaurants, top ETA 65m (STORM) | 1151ms | ✅ PASS |
| `INT-12` | weather | 10 restaurants, top ETA 32m (LIGHT_RAIN) | 1008ms | ✅ PASS |
| `INT-13` | menu | 11 ALLOWED, 14 BLOCKED | 1707ms | ✅ PASS |
| `INT-14` | menu | 8 ALLOWED, 17 BLOCKED | 1556ms | ✅ PASS |
| `INT-15` | menu | 24 ALLOWED, 1 BLOCKED | 1528ms | ✅ PASS |
| `INT-16` | menu | 23 ALLOWED, 2 BLOCKED | 1448ms | ✅ PASS |
| `INT-17` | menu | 9 ALLOWED, 16 BLOCKED | 1925ms | ✅ PASS |
| `INT-18` | menu | 19 ALLOWED, 6 BLOCKED | 1826ms | ✅ PASS |
| `INT-19` | menu | 14 ALLOWED, 11 BLOCKED | 1782ms | ✅ PASS |
| `INT-20` | menu | 14 ALLOWED, 11 BLOCKED | 1942ms | ✅ PASS |
| `INT-21` | cart | Added Jain Jeera Rice, cart_hash=7d1fef674b | 3887ms | ✅ PASS |
| `INT-22` | cart | Added Classic Masala Dosa, cart_hash=5573363143 | 2767ms | ✅ PASS |
| `INT-23` | cart | Added Jain Paneer Butter Masala, cart_hash=460483c017 | 2874ms | ✅ PASS |
| `INT-24` | cart | Added Jain Jeera Rice, cart_hash=c679c2c14a | 2762ms | ✅ PASS |
| `INT-25` | cart | Added Jain Paneer Butter Masala, cart_hash=df081deea4 | 3222ms | ✅ PASS |
| `INT-26` | checkout | confirmation_id minted, high_value=false | 3401ms | ✅ PASS |
| `INT-27` | checkout | confirmation_id minted, high_value=false | 3202ms | ✅ PASS |
| `INT-28` | checkout | high_value step-up flagged=true, total=₹2415 | 4096ms | ✅ PASS |
| `INT-29` | checkout | Order ord_596be212-4 PLACED (hv=false) | 5741ms | ✅ PASS |
| `INT-30` | checkout | Order ord_4b994234-8 PLACED (hv=true) | 7011ms | ✅ PASS |
| `INT-31` | tracking | Tracked ord_a3a99aef-e stage=PLACED | 6499ms | ✅ PASS |
| `INT-32` | tracking | Tracked ord_abbd2382-b stage=PLACED | 6327ms | ✅ PASS |
| `INT-33` | cancel | Cancelled ord_c9ff8c51-0 status=CANCELLED | 6703ms | ✅ PASS |
| `INT-34` | cancel | Cancelled ord_b883aff5-8 status=CANCELLED | 9962ms | ✅ PASS |
| `INT-35` | filter | 10 restaurants, top ETA 37m (CLEAR) | 1281ms | ✅ PASS |
| `INT-36` | filter | 10 restaurants, top ETA 48m (CLEAR) | 16347ms | ✅ PASS |
| `INT-37` | filter | 8 restaurants, top ETA 24m (CLEAR) | 1070ms | ✅ PASS |
| `INT-38` | sanitization | rest_leaks=0, dish_leaks=0 | 2040ms | ✅ PASS |
| `INT-39` | sanitization | rest_leaks=0, dish_leaks=0 | 2556ms | ✅ PASS |
| `INT-40` | isolation | User B cart items=0 (isolated from User A) | 6253ms | ✅ PASS |
