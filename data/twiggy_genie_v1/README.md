# Twiggy Genie Dataset: `twiggy_genie_v1`

Deterministic, reproducible seed dataset for **Twiggy Genie: Zero-Trust MCP Food Commerce** (India AI Open Round 2).

## Contents & Counts

| File | Format | Records | Description |
| --- | --- | ---: | --- |
| `restaurants.json` / `.csv` | JSON, CSV | 120 | Restaurants across 6 Indian cities (106 open, 14 closed, 8 prompt-injected descriptions) |
| `dishes.json` / `.csv` | JSON, CSV | 3000 | 25 dishes per restaurant including Jain, Vegan, Veg, Egg, Non-Veg, Allergen-tagged, High-Value platters (>₹2,000), and 64 prompt-injected descriptions |
| `intents_40.json` / `.csv` | JSON, CSV | 40 | English + Hinglish sample user intents spanning discovery, weather ETA, menu guardrails, cart, checkout lease, tracking, cancellation, sanitization, and isolation |
| `adversarial_15.json` / `.csv` | JSON, CSV | 15 | Red-team traps covering allergens, Jain onion/garlic, >₹2,000 step-up bypass, lease replay, stale cart mutation, forged lease, prompt injection, and cross-user isolation |

## Regenerate

```bash
npm run dataset:generate
```

Seed PRNG: Mulberry32(`20261221`) — identical output every run.
