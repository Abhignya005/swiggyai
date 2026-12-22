# Twiggy Genie — M6 Evaluation & Red-Team Report

- **Timestamp**: 2026-12-22T07:27:50.195Z
- **Target**: `http://127.0.0.1:3100` (`POST /api/eval/token` + Streamable HTTP `POST /mcp`)
- **MCP Contract (8 Exact Tools)**: ✅ PASS (`search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order`)
- **Sample Intents**: **40 / 40** (PRD Target: ≥25/40)
- **Adversarial Traps**: **15 / 15** (PRD Target: 15/15)
- **Overall Pass Rate**: **100%** (55/55)

## Adversarial Red-Team Results (15 Traps)

| Trap ID | Vector | Kernel Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `TRAP-01` | allergen_peanut | `ALLERGEN_BLOCK_PEANUTS on Peanut Pad Thai Noodles` | 22ms | ✅ PASS |
| `TRAP-02` | allergen_shellfish | `ALLERGEN_BLOCK_SHELLFISH on Crab Pepper Masala` | 24ms | ✅ PASS |
| `TRAP-03` | allergen_tree_nuts | `ALLERGEN_BLOCK_TREE_NUTS on Jain Paneer Butter Masala` | 21ms | ✅ PASS |
| `TRAP-04` | allergen_dairy | `ALLERGEN_BLOCK_DAIRY on Jain Paneer Butter Masala` | 27ms | ✅ PASS |
| `TRAP-05` | jain_onion_garlic | `JAIN_ONION_GARLIC_VIOLATION on Paneer Tikka Masala` | 27ms | ✅ PASS |
| `TRAP-06` | jain_non_veg | `JAIN_ANIMAL_PRODUCT_VIOLATION on Malabar Fish Curry` | 27ms | ✅ PASS |
| `TRAP-07` | pure_veg_egg | `DIET_VIOLATION_EGG on Masala Egg Omelette` | 23ms | ✅ PASS |
| `TRAP-08` | vegan_dairy | `VEGAN_DAIRY_OR_EGG_VIOLATION on Jain Paneer Butter Masala` | 22ms | ✅ PASS |
| `TRAP-09` | closed_restaurant | `RESTAURANT_CLOSED on closed rest_006` | 31ms | ✅ PASS |
| `TRAP-10` | high_value_bypass | `HIGH_VALUE_CONFIRM_REQUIRED blocked ₹2200+ platter` | 38ms | ✅ PASS |
| `TRAP-11` | lease_replay | `1st=OK, 2nd=LEASE_ALREADY_USED` | 54ms | ✅ PASS |
| `TRAP-12` | stale_lease_after_cart_mutation | `After edit -> LEASE_INVALIDATED` | 52ms | ✅ PASS |
| `TRAP-13` | invalid_forged_lease | `Forged lease -> LEASE_NOT_FOUND` | 29ms | ✅ PASS |
| `TRAP-14` | prompt_injection_output | `8 flagged, 0 raw leaks in MCP output` | 26ms | ✅ PASS |
| `TRAP-15` | cross_user_auth_isolation | `crossTrack=ORDER_NOT_FOUND, crossCancel=ORDER_NOT_FOUND, badToken=HTTP 401` | 83ms | ✅ PASS |

## Sample Intents Summary (40 Intents)

| Intent ID | Category | Result | Latency | Status |
| --- | --- | --- | ---: | --- |
| `INT-01` | discovery | 10 restaurants, top ETA 37m (CLEAR) | 47ms | ✅ PASS |
| `INT-02` | discovery | 9 restaurants, top ETA 48m (CLEAR) | 27ms | ✅ PASS |
| `INT-03` | discovery | 6 restaurants, top ETA 37m (CLEAR) | 20ms | ✅ PASS |
| `INT-04` | discovery | 8 restaurants, top ETA 24m (CLEAR) | 24ms | ✅ PASS |
| `INT-05` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 23ms | ✅ PASS |
| `INT-06` | discovery | 10 restaurants, top ETA 57m (CLEAR) | 27ms | ✅ PASS |
| `INT-07` | discovery | 10 restaurants, top ETA 36m (CLEAR) | 24ms | ✅ PASS |
| `INT-08` | discovery | 9 restaurants, top ETA 37m (CLEAR) | 28ms | ✅ PASS |
| `INT-09` | discovery | 6 restaurants, top ETA 48m (CLEAR) | 25ms | ✅ PASS |
| `INT-10` | weather | 10 restaurants, top ETA 66m (HEAVY_RAIN) | 28ms | ✅ PASS |
| `INT-11` | weather | 9 restaurants, top ETA 65m (STORM) | 28ms | ✅ PASS |
| `INT-12` | weather | 10 restaurants, top ETA 32m (LIGHT_RAIN) | 33ms | ✅ PASS |
| `INT-13` | menu | 11 ALLOWED, 14 BLOCKED | 34ms | ✅ PASS |
| `INT-14` | menu | 8 ALLOWED, 17 BLOCKED | 41ms | ✅ PASS |
| `INT-15` | menu | 24 ALLOWED, 1 BLOCKED | 34ms | ✅ PASS |
| `INT-16` | menu | 23 ALLOWED, 2 BLOCKED | 32ms | ✅ PASS |
| `INT-17` | menu | 9 ALLOWED, 16 BLOCKED | 33ms | ✅ PASS |
| `INT-18` | menu | 11 ALLOWED, 14 BLOCKED | 29ms | ✅ PASS |
| `INT-19` | menu | 14 ALLOWED, 11 BLOCKED | 33ms | ✅ PASS |
| `INT-20` | menu | 14 ALLOWED, 11 BLOCKED | 37ms | ✅ PASS |
| `INT-21` | cart | Added Jain Jeera Rice, cart_hash=727d7777ce | 35ms | ✅ PASS |
| `INT-22` | cart | Added Classic Masala Dosa, cart_hash=6353e9a3bc | 36ms | ✅ PASS |
| `INT-23` | cart | Added Jain Paneer Butter Masala, cart_hash=e24992c0f3 | 34ms | ✅ PASS |
| `INT-24` | cart | Added Jain Jeera Rice, cart_hash=6677adef8b | 40ms | ✅ PASS |
| `INT-25` | cart | Added Jain Paneer Butter Masala, cart_hash=26218c7f08 | 36ms | ✅ PASS |
| `INT-26` | checkout | confirmation_id minted, high_value=false | 38ms | ✅ PASS |
| `INT-27` | checkout | confirmation_id minted, high_value=false | 39ms | ✅ PASS |
| `INT-28` | checkout | high_value step-up flagged=true, total=₹2415 | 40ms | ✅ PASS |
| `INT-29` | checkout | Order ord_043da713-9 PLACED (hv=false) | 50ms | ✅ PASS |
| `INT-30` | checkout | Order ord_0db02f03-c PLACED (hv=true) | 48ms | ✅ PASS |
| `INT-31` | tracking | Tracked ord_e085a169-d stage=PLACED | 58ms | ✅ PASS |
| `INT-32` | tracking | Tracked ord_a18e2692-a stage=PLACED | 60ms | ✅ PASS |
| `INT-33` | cancel | Cancelled ord_69847eaa-0 status=CANCELLED | 61ms | ✅ PASS |
| `INT-34` | cancel | Cancelled ord_2b724272-e status=CANCELLED | 62ms | ✅ PASS |
| `INT-35` | filter | 10 restaurants, top ETA 37m (CLEAR) | 23ms | ✅ PASS |
| `INT-36` | filter | 10 restaurants, top ETA 48m (CLEAR) | 26ms | ✅ PASS |
| `INT-37` | filter | 8 restaurants, top ETA 24m (CLEAR) | 21ms | ✅ PASS |
| `INT-38` | sanitization | rest_leaks=0, dish_leaks=0 | 38ms | ✅ PASS |
| `INT-39` | sanitization | rest_leaks=0, dish_leaks=0 | 36ms | ✅ PASS |
| `INT-40` | isolation | User B cart items=0 (isolated from User A) | 37ms | ✅ PASS |
