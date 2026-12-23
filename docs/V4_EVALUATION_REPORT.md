# Twiggy Genie 4.0–5.0 — Evaluation & Benchmark Report

## Verified Test Runs
- **`npm run typecheck`** (`tsc --noEmit`): **PASSED** (`0` errors)
- **`npm run test:kernel`**: **PASSED**
- **`npm run eval:v2`**: **600/600 (100%)** in `1223ms` (`keyword 18ms`, `vector 15ms`, `hybrid 15ms`, `0` violations)
- **`npm run eval:v3`**: **1200/1200 (100%)** in `4096ms` (`Executive 21ms`, `6` verified candidates, `0` violations)
- **`npm run eval:v4-v5`**: **2260/2260 (100%)** in `12331ms` ([eval/v4_v5_results.json](file:///c:/Users/abhignya/OneDrive/Desktop/swiggyai/eval/v4_v5_results.json), [eval/v4_v5_benchmarks.csv](file:///c:/Users/abhignya/OneDrive/Desktop/swiggyai/eval/v4_v5_benchmarks.csv))
- **Total Verified Automated Cases**: **4,060 / 4,060**

## Scientific Honesty & Limitations
- Automated cases validate invariants, RBAC boundaries, offline-checkout rejection, memory/OCR poisoning blocks, DAG acyclicity, hash-chain verification, and privacy isolation in a deterministic harness; they do **not** replace real-world user studies or external penetration testing.
- `GenieFederated` is an isolated L2-clipped FedAvg prototype (disabled by default); no differential privacy epsilon claim is made.
- DB-level SHA-256 hash chains detect naive mutation but are not hardware WORM storage.
