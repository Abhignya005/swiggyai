# Twiggy Genie 2.0 — UI Components Inventory

## Brand & Core Glass Primitives
- `src/components/ui/BrandMark.tsx`: `BrandMark`, `BrandLogo`, `GenieAvatar` (animated steam & sparkles when `thinking={true}`).
- `src/components/ui/Glass.tsx`: `GlassPanel`, `GradientButton`, `ThemeToggle`, `AllergenWarning`, `NutritionRing`, `SkeletonCard`, `EmptyState`.
- `src/lib/ui/food-images.ts`: `FOOD_CATEGORIES`, `getDishImage()`, `getRestaurantImage()`.

## Application Workspaces
- `src/components/HomeHero.tsx`: Cinematic hero with glass AI search bar, voice STT trigger, prompt chips, floating food composition, and clickable category carousel.
- `src/components/GenieWorkspace.tsx`: Floating glass navbar, desktop tab strip, mobile frosted bottom bar, Genie Chat + Live Tool & Guardrail Trace, and Policy Profile modal.
- `src/components/RestaurantExplorer.tsx`: Image-first glass restaurant cards, cinematic restaurant cover header, dish cards with thumbnails, `AllergenWarning`, and raw-vs-sanitized injection diff.
- `src/components/CartDrawer.tsx`: Floating desktop / full-screen mobile glass cart drawer with SHA-256 `cart_hash`, confirmation lease countdown, and `>₹2,000` step-up gate.
- `src/components/OrderTrackerCard.tsx`: Live SSE stage timeline, weather ETA pill, immutable order event audit log.
- `src/components/IntelligenceHub.tsx`: Hybrid RAG search with dish photography, Paise Budget Optimizer, and Privacy-Safe Group Ordering.
- `src/components/InsightsMemoryHub.tsx`: Spending Analytics (+ CSV export), *"What Genie remembers about you"* memory CRUD, and opt-in Proactive Notifications.
- `src/components/OpsAdminHub.tsx`: RBAC role switcher (`CUSTOMER` / `MERCHANT` / `ADMIN`), GenieGuard dark glass security feed, AI Observability, and Merchant Console.
- `src/components/McpConsole.tsx`: `/mcp` endpoint summary, Claude/Cursor JSON config, curl snippets, and M6 eval results.

