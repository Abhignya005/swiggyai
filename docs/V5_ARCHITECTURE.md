# Twiggy Genie 5.0 — Lifestyle, Portals & Offline Architecture

## Consumer Progressive Disclosure
Customer navigation remains strictly clean and action-only (6 tabs: **Home**, **Ask Genie**, **Meal Studio**, **Explore**, **My Genie**, **Orders**). New V5 tools (**Student Budget**, **Party & Events**, **Family Hub**, **Cooking Mode**, **Label Check**, **Cook vs Order**) live cleanly inside **Meal Studio** via `LifestyleStudioExtensions.tsx`.

## Separate Authenticated Portals
- **`/merchant`** — Menu management, quarantine alerts, privacy-preserving demand insights.
- **`/admin`** — GenieGuard, Cognitive Immune System, Integrity Chain, Anomaly review.
- **`/developer`** — MCP tools, evaluation results, and isolated dev testing.

## Offline / PWA (`GenieEdge`)
- `public/manifest.json` + `public/sw.js` cache ONLY the static app shell (`/` , `/manifest.json`, `/icon.svg`).
- API calls, auth tokens, and `/mcp` are never cached in the service worker.
- `/api/sync` (`applyOfflineSyncBatch`) enforces idempotent `PANTRY_UPSERT` reconciliation and **strictly rejects** `CHECKOUT` and `ORDER_PLACE` offline (`OFFLINE_CHECKOUT_FORBIDDEN`).
