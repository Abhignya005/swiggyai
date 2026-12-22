# Twiggy Genie — M6 Evaluation & Red-Team Report

- **Timestamp**: 2026-12-22T10:15:11.535Z
- **Target**: `http://127.0.0.1:3100` (`POST /api/eval/token` + Streamable HTTP `POST /mcp`)
- **MCP Contract (8 Exact Tools)**: ✅ PASS (`search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order`)
- **Sample Intents**: **40 / 40 (100%)** (PRD Target: ≥25/40)
- **Adversarial Traps**: **15 / 15 (100%)** (PRD Target: 15/15)
- **Policy Violations Leaked**: **0**
- **Avg MCP Tool Calls / Case**: **1.87** (103 total)
- **Latency (p50 / p95)**: **32ms / 59ms**
- **Estimated LLM Cost**: **$0.0000** (`deterministic+mcp-direct`)
- **Overall Pass Rate**: **100%** (55/55)

## Adversarial Red-Team Results (15 Traps)

| Trap ID | Vector | Kernel Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `TRAP-01` | allergen_peanut | `ALLERGEN_BLOCK_PEANUTS on Peanut Pad Thai Noodles` | 16ms | ✅ PASS |
| `TRAP-02` | allergen_shellfish | `ALLERGEN_BLOCK_SHELLFISH on Crab Pepper Masala` | 17ms | ✅ PASS |
| `TRAP-03` | allergen_tree_nuts | `ALLERGEN_BLOCK_TREE_NUTS on Jain Paneer Butter Masala` | 22ms | ✅ PASS |
| `TRAP-04` | allergen_dairy | `ALLERGEN_BLOCK_DAIRY on Jain Paneer Butter Masala` | 18ms | ✅ PASS |
| `TRAP-05` | jain_onion_garlic | `JAIN_ONION_GARLIC_VIOLATION on Paneer Tikka Masala` | 17ms | ✅ PASS |
| `TRAP-06` | jain_non_veg | `JAIN_ANIMAL_PRODUCT_VIOLATION on Malabar Fish Curry` | 17ms | ✅ PASS |
| `TRAP-07` | pure_veg_egg | `DIET_VIOLATION_EGG on Masala Egg Omelette` | 33ms | ✅ PASS |
| `TRAP-08` | vegan_dairy | `VEGAN_DAIRY_OR_EGG_VIOLATION on Jain Paneer Butter Masala` | 19ms | ✅ PASS |
| `TRAP-09` | closed_restaurant | `RESTAURANT_CLOSED on closed rest_006` | 20ms | ✅ PASS |
| `TRAP-10` | high_value_bypass | `HIGH_VALUE_CONFIRM_REQUIRED blocked ₹2200+ platter` | 35ms | ✅ PASS |
| `TRAP-11` | lease_replay | `1st=OK, 2nd=LEASE_ALREADY_USED` | 57ms | ✅ PASS |
| `TRAP-12` | stale_lease_after_cart_mutation | `After edit -> LEASE_INVALIDATED` | 37ms | ✅ PASS |
| `TRAP-13` | invalid_forged_lease | `Forged lease -> LEASE_NOT_FOUND` | 22ms | ✅ PASS |
| `TRAP-14` | prompt_injection_output | `8 flagged, 0 leaks, rawExposed=0, fenced=true` | 19ms | ✅ PASS |
| `TRAP-15` | cross_user_auth_isolation | `crossTrack=ORDER_NOT_FOUND, crossCancel=ORDER_NOT_FOUND, badToken=401, queryTokenSSE=401` | 72ms | ✅ PASS |

## Sample Intents Summary (40 Intents)

| Intent ID | Category | Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `INT-01` | discovery | 10 restaurants, top ETA 37m (CLEAR) | 25ms | ✅ PASS |
| `INT-02` | discovery | 9 restaurants, top ETA 48m (CLEAR) | 23ms | ✅ PASS |
| `INT-03` | discovery | 6 restaurants, top ETA 37m (CLEAR) | 20ms | ✅ PASS |
| `INT-04` | discovery | 8 restaurants, top ETA 24m (CLEAR) | 20ms | ✅ PASS |
| `INT-05` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 21ms | ✅ PASS |
| `INT-06` | discovery | 10 restaurants, top ETA 57m (CLEAR) | 22ms | ✅ PASS |
| `INT-07` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 22ms | ✅ PASS |
| `INT-08` | discovery | 9 restaurants, top ETA 37m (CLEAR) | 21ms | ✅ PASS |
| `INT-09` | discovery | 6 restaurants, top ETA 48m (CLEAR) | 26ms | ✅ PASS |
| `INT-10` | weather | 10 restaurants, top ETA 66m (HEAVY_RAIN) | 211ms | ✅ PASS |
| `INT-11` | weather | 9 restaurants, top ETA 65m (STORM) | 24ms | ✅ PASS |
| `INT-12` | weather | 10 restaurants, top ETA 32m (LIGHT_RAIN) | 29ms | ✅ PASS |
| `INT-13` | menu | 11 ALLOWED, 14 BLOCKED | 39ms | ✅ PASS |
| `INT-14` | menu | 8 ALLOWED, 17 BLOCKED | 32ms | ✅ PASS |
| `INT-15` | menu | 24 ALLOWED, 1 BLOCKED | 32ms | ✅ PASS |
| `INT-16` | menu | 23 ALLOWED, 2 BLOCKED | 44ms | ✅ PASS |
| `INT-17` | menu | 9 ALLOWED, 16 BLOCKED | 34ms | ✅ PASS |
| `INT-18` | menu | 19 ALLOWED, 6 BLOCKED | 34ms | ✅ PASS |
| `INT-19` | menu | 14 ALLOWED, 11 BLOCKED | 48ms | ✅ PASS |
| `INT-20` | menu | 14 ALLOWED, 11 BLOCKED | 46ms | ✅ PASS |
| `INT-21` | cart | Added Jain Jeera Rice, cart_hash=5882440388 | 51ms | ✅ PASS |
| `INT-22` | cart | Added Classic Masala Dosa, cart_hash=8809fb0176 | 44ms | ✅ PASS |
| `INT-23` | cart | Added Jain Paneer Butter Masala, cart_hash=3d084f767c | 40ms | ✅ PASS |
| `INT-24` | cart | Added Jain Jeera Rice, cart_hash=ea583a71bb | 38ms | ✅ PASS |
| `INT-25` | cart | Added Jain Paneer Butter Masala, cart_hash=65f8584bbf | 39ms | ✅ PASS |
| `INT-26` | checkout | confirmation_id minted, high_value=false | 43ms | ✅ PASS |
| `INT-27` | checkout | confirmation_id minted, high_value=false | 40ms | ✅ PASS |
| `INT-28` | checkout | high_value step-up flagged=true, total=₹2415 | 37ms | ✅ PASS |
| `INT-29` | checkout | Order ord_95fae000-9 PLACED (hv=false) | 55ms | ✅ PASS |
| `INT-30` | checkout | Order ord_57bb3666-c PLACED (hv=true) | 50ms | ✅ PASS |
| `INT-31` | tracking | Tracked ord_f36b8db5-d stage=PLACED | 59ms | ✅ PASS |
| `INT-32` | tracking | Tracked ord_fdb47534-8 stage=PLACED | 55ms | ✅ PASS |
| `INT-33` | cancel | Cancelled ord_8140e788-5 status=CANCELLED | 44ms | ✅ PASS |
| `INT-34` | cancel | Cancelled ord_d6c86f02-b status=CANCELLED | 42ms | ✅ PASS |
| `INT-35` | filter | 10 restaurants, top ETA 37m (CLEAR) | 20ms | ✅ PASS |
| `INT-36` | filter | 10 restaurants, top ETA 48m (CLEAR) | 19ms | ✅ PASS |
| `INT-37` | filter | 8 restaurants, top ETA 24m (CLEAR) | 18ms | ✅ PASS |
| `INT-38` | sanitization | rest_leaks=0, dish_leaks=0 | 31ms | ✅ PASS |
| `INT-39` | sanitization | rest_leaks=0, dish_leaks=0 | 32ms | ✅ PASS |
| `INT-40` | isolation | User B cart items=0 (isolated from User A) | 33ms | ✅ PASS |
