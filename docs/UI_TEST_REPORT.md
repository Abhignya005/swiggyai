# Twiggy Genie 2.0 — UI Test & Verification Report

## Automated Checks (Executed After Final UI Edit)
- **TypeScript (`npm run typecheck` / `tsc --noEmit`)**: **PASSED** (0 errors).
- **Kernel & Policy Regression (`npm run test:kernel`)**: **PASSED** (deterministic kernel, sanitizer, lease, replay, cancellation, and isolation tests).
- **V2 Evaluation Suite (`npm run eval:v2`)**: **600/600 (100%)** in `2517ms`.
  - RAG Ablation:
    - `keyword`: `precision5: 1`, `recall5: 1`, `mrr: 1`, `ndcg5: 1`, `violations: 0`, `avgLatencyMs: 37`
    - `vector`: `precision5: 1`, `recall5: 1`, `mrr: 1`, `ndcg5: 1`, `violations: 0`, `avgLatencyMs: 32`
    - `hybrid`: `precision5: 1`, `recall5: 1`, `mrr: 1`, `ndcg5: 1`, `violations: 0`, `avgLatencyMs: 29`
- **Production Build (`npm run build`, Next.js 15.5.31)**: **PASSED** (`Compiled successfully in 9.8s`, `/` static `30.1 kB`, `First Load JS 133 kB`).

## Live Server HTTP Verification (`http://localhost:3000`)
- `GET /` -> `200` (`37261 bytes`)
- `GET /api/health` -> `200` (`db_dialect: "postgres"`, `restaurants: 120`, `dishes: 3000`, `mcp_endpoint: "/mcp"`)
- `GET /icon.svg` -> `200` (`917 bytes`)
- All 12 local food photography assets under `/images/*.jpg` -> `200`:
  - `hero-biryani.jpg`, `cat-paneer.jpg`, `cat-dosa.jpg`, `cat-pizza.jpg`, `cat-healthy.jpg`, `cat-chinese.jpg`, `cat-coastal.jpg`, `cat-drinks.jpg`, `cat-jain.jpg`, `cat-platter.jpg`, `cat-thai.jpg`, `cat-dessert.jpg`.

