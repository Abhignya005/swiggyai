# Twiggy Genie 3.0 — API & MCP Reference

## Cognitive REST Endpoints (Bearer Authenticated, Zod Validated)
- `GET / POST / DELETE /api/cognitive/executive` — Working memory inspect/reset & Cognitive Executive run
- `GET / PATCH / DELETE /api/cognitive/taste-profile` — GenieMind Taste Twin CRUD
- `GET / POST / DELETE /api/cognitive/memory` — 6-type Memory Palace search, store (GenieGuard screened), delete
- `GET / PATCH /api/cognitive/consent` — Granular 11-flag privacy consent controls
- `POST /api/cognitive/vision` — GenieVision multimodal upload (JPEG/PNG/WebP magic-byte validated, OCR fenced)
- `GET / POST /api/cognitive/simulate` — GenieImagine read-only What-If simulation & explicit `apply`
- `GET / POST /api/cognitive/feedback` — GenieLearn explicit feedback & soft taste adaptation
- `GET / POST /api/cognitive/routines` — GeniePredict routine detection & reminders
- `GET / POST /api/cognitive/recovery` — GenieRescue event-driven recovery plans
- `GET / POST / DELETE /api/pantry` — GeniePantry items, safe recipe matches & sustainability report
- `GET / POST / PATCH /api/meal-plans` — GenieLife daily/weekly plans & lockable meal slots
- `GET /api/discovery` — GenieDiscover MMR curiosity recommendations
- `POST /api/groups/negotiation` — GenieDebate fairness proposals & member-only voting
- `GET /api/merchant/intelligence` — GenieWorld privacy-preserving merchant insights (`MERCHANT`/`ADMIN`)

## MCP Tools (`/mcp` Streamable HTTP)
Preserves all **8 core tools** + **12 V2 tools**, plus **14 V3 cognitive tools**:
`get_taste_profile`, `update_taste_preferences`, `search_episodic_memory`, `manage_cognitive_memory`, `submit_food_feedback`, `get_current_food_context`, `simulate_meal_scenario`, `evaluate_meal_candidates`, `view_pantry`, `manage_pantry_item`, `generate_meal_plan`, `discover_new_foods`, `suggest_recovery_options`, `get_merchant_demand_insights`.
(`MCP_LEGACY_STRICT=true` restricts `/mcp` to the original 8 core tools.)

