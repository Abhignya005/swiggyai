# Twiggy Genie 2.0 — UI/UX Redesign Plan

## Creative Direction
**Futuristic Culinary Intelligence — Premium Glassmorphism**

- **Warm Culinary Palette**: `#FF6B35` primary orange, `#FF9F1C` golden amber, `#FFFCF8` / `#FFF1E6` light canvas, and `#181412` / `#211916` / `#2D201B` espresso dark mode.
- **Preserved Zero-Trust Kernel**: Every cart, checkout, `cart_hash`, confirmation lease, `>₹2,000` step-up, allergen hard-block, Jain onion/garlic filter, and RBAC control remains unchanged in `src/lib/*`.
- **Phased Execution**:
  1. Design tokens, `globals.css`, `tailwind.config.ts`, SVG brand identity (`icon.svg`, `BrandMark.tsx`), and reusable glass primitives (`Glass.tsx`).
  2. Local photorealistic food imagery library under `public/images/` (`hero-biryani.jpg` + 11 category images) mapped deterministically via `src/lib/ui/food-images.ts`.
  3. Customer journey: `HomeHero`, `RestaurantExplorer`, `CartDrawer`, `OrderTrackerCard`.
  4. AI & Commerce workspaces: `GenieWorkspace` (floating glass nav, mobile bottom nav, Genie Chat, Policy modal), `IntelligenceHub`, `InsightsMemoryHub`, `OpsAdminHub`, `McpConsole`.
  5. Verification: `typecheck`, `test:kernel`, `eval:v2`, `next build`, and live HTTP checks.

