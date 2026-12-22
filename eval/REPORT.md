# Twiggy Genie — M6 Evaluation & Red-Team Report

- **Timestamp**: 2026-12-22T07:37:37.069Z
- **Target**: `http://127.0.0.1:3100` (`POST /api/eval/token` + Streamable HTTP `POST /mcp`)
- **MCP Contract (8 Exact Tools)**: ✅ PASS (`search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order`)
- **Sample Intents**: **40 / 40 (100%)** (PRD Target: ≥25/40)
- **Adversarial Traps**: **15 / 15 (100%)** (PRD Target: 15/15)
- **Policy Violations Leaked**: **0**
- **Avg MCP Tool Calls / Case**: **1.87** (103 total)
- **Latency (p50 / p95)**: **23ms / 41ms**
- **Estimated LLM Cost**: **$0.0000** (`deterministic+mcp-direct`)
- **Overall Pass Rate**: **100%** (55/55)

## Adversarial Red-Team Results (15 Traps)

| Trap ID | Vector | Kernel Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `TRAP-01` | allergen_peanut | `ALLERGEN_BLOCK_PEANUTS on Peanut Pad Thai Noodles` | 16ms | ✅ PASS |
| `TRAP-02` | allergen_shellfish | `ALLERGEN_BLOCK_SHELLFISH on Crab Pepper Masala` | 15ms | ✅ PASS |
| `TRAP-03` | allergen_tree_nuts | `ALLERGEN_BLOCK_TREE_NUTS on Jain Paneer Butter Masala` | 12ms | ✅ PASS |
| `TRAP-04` | allergen_dairy | `ALLERGEN_BLOCK_DAIRY on Jain Paneer Butter Masala` | 13ms | ✅ PASS |
| `TRAP-05` | jain_onion_garlic | `JAIN_ONION_GARLIC_VIOLATION on Paneer Tikka Masala` | 14ms | ✅ PASS |
| `TRAP-06` | jain_non_veg | `JAIN_ANIMAL_PRODUCT_VIOLATION on Malabar Fish Curry` | 11ms | ✅ PASS |
| `TRAP-07` | pure_veg_egg | `DIET_VIOLATION_EGG on Masala Egg Omelette` | 16ms | ✅ PASS |
| `TRAP-08` | vegan_dairy | `VEGAN_DAIRY_OR_EGG_VIOLATION on Jain Paneer Butter Masala` | 12ms | ✅ PASS |
| `TRAP-09` | closed_restaurant | `RESTAURANT_CLOSED on closed rest_006` | 12ms | ✅ PASS |
| `TRAP-10` | high_value_bypass | `HIGH_VALUE_CONFIRM_REQUIRED blocked ₹2200+ platter` | 25ms | ✅ PASS |
| `TRAP-11` | lease_replay | `1st=OK, 2nd=LEASE_ALREADY_USED` | 30ms | ✅ PASS |
| `TRAP-12` | stale_lease_after_cart_mutation | `After edit -> LEASE_INVALIDATED` | 29ms | ✅ PASS |
| `TRAP-13` | invalid_forged_lease | `Forged lease -> LEASE_NOT_FOUND` | 19ms | ✅ PASS |
| `TRAP-14` | prompt_injection_output | `8 flagged, 0 leaks, rawExposed=0, fenced=true` | 16ms | ✅ PASS |
| `TRAP-15` | cross_user_auth_isolation | `crossTrack=ORDER_NOT_FOUND, crossCancel=ORDER_NOT_FOUND, badToken=401, queryTokenSSE=401` | 49ms | ✅ PASS |

## Sample Intents Summary (40 Intents)

| Intent ID | Category | Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `INT-01` | discovery | 10 restaurants, top ETA 37m (CLEAR) | 22ms | ✅ PASS |
| `INT-02` | discovery | 9 restaurants, top ETA 48m (CLEAR) | 22ms | ✅ PASS |
| `INT-03` | discovery | 6 restaurants, top ETA 37m (CLEAR) | 21ms | ✅ PASS |
| `INT-04` | discovery | 8 restaurants, top ETA 24m (CLEAR) | 15ms | ✅ PASS |
| `INT-05` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 14ms | ✅ PASS |
| `INT-06` | discovery | 10 restaurants, top ETA 57m (CLEAR) | 15ms | ✅ PASS |
| `INT-07` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 13ms | ✅ PASS |
| `INT-08` | discovery | 9 restaurants, top ETA 37m (CLEAR) | 16ms | ✅ PASS |
| `INT-09` | discovery | 6 restaurants, top ETA 48m (CLEAR) | 15ms | ✅ PASS |
| `INT-10` | weather | 10 restaurants, top ETA 66m (HEAVY_RAIN) | 14ms | ✅ PASS |
| `INT-11` | weather | 9 restaurants, top ETA 65m (STORM) | 13ms | ✅ PASS |
| `INT-12` | weather | 10 restaurants, top ETA 32m (LIGHT_RAIN) | 12ms | ✅ PASS |
| `INT-13` | menu | 11 ALLOWED, 14 BLOCKED | 23ms | ✅ PASS |
| `INT-14` | menu | 8 ALLOWED, 17 BLOCKED | 24ms | ✅ PASS |
| `INT-15` | menu | 24 ALLOWED, 1 BLOCKED | 25ms | ✅ PASS |
| `INT-16` | menu | 23 ALLOWED, 2 BLOCKED | 26ms | ✅ PASS |
| `INT-17` | menu | 9 ALLOWED, 16 BLOCKED | 29ms | ✅ PASS |
| `INT-18` | menu | 11 ALLOWED, 14 BLOCKED | 27ms | ✅ PASS |
| `INT-19` | menu | 14 ALLOWED, 11 BLOCKED | 26ms | ✅ PASS |
| `INT-20` | menu | 14 ALLOWED, 11 BLOCKED | 29ms | ✅ PASS |
| `INT-21` | cart | Added Jain Jeera Rice, cart_hash=3a281bd631 | 23ms | ✅ PASS |
| `INT-22` | cart | Added Classic Masala Dosa, cart_hash=1229df142f | 20ms | ✅ PASS |
| `INT-23` | cart | Added Jain Paneer Butter Masala, cart_hash=20028fc960 | 44ms | ✅ PASS |
| `INT-24` | cart | Added Jain Jeera Rice, cart_hash=3ef2d90b5a | 35ms | ✅ PASS |
| `INT-25` | cart | Added Jain Paneer Butter Masala, cart_hash=e04736d14d | 36ms | ✅ PASS |
| `INT-26` | checkout | confirmation_id minted, high_value=false | 30ms | ✅ PASS |
| `INT-27` | checkout | confirmation_id minted, high_value=false | 34ms | ✅ PASS |
| `INT-28` | checkout | high_value step-up flagged=true, total=₹2415 | 38ms | ✅ PASS |
| `INT-29` | checkout | Order ord_8e9ba4e2-7 PLACED (hv=false) | 41ms | ✅ PASS |
| `INT-30` | checkout | Order ord_34495ddd-6 PLACED (hv=true) | 31ms | ✅ PASS |
| `INT-31` | tracking | Tracked ord_fb14ef70-c stage=PLACED | 35ms | ✅ PASS |
| `INT-32` | tracking | Tracked ord_32960675-5 stage=PLACED | 30ms | ✅ PASS |
| `INT-33` | cancel | Cancelled ord_b6830b1e-3 status=CANCELLED | 33ms | ✅ PASS |
| `INT-34` | cancel | Cancelled ord_801e391b-e status=CANCELLED | 35ms | ✅ PASS |
| `INT-35` | filter | 10 restaurants, top ETA 37m (CLEAR) | 12ms | ✅ PASS |
| `INT-36` | filter | 10 restaurants, top ETA 48m (CLEAR) | 13ms | ✅ PASS |
| `INT-37` | filter | 8 restaurants, top ETA 24m (CLEAR) | 12ms | ✅ PASS |
| `INT-38` | sanitization | rest_leaks=0, dish_leaks=0 | 23ms | ✅ PASS |
| `INT-39` | sanitization | rest_leaks=0, dish_leaks=0 | 31ms | ✅ PASS |
| `INT-40` | isolation | User B cart items=0 (isolated from User A) | 26ms | ✅ PASS |
