# Twiggy Genie 3.0 — Research & Benchmarking Report

**Direction:** *Brain-Inspired Cognitive Agentic Intelligence for Personalized and Secure Food Commerce*

## Measured Architecture Comparison
| System | Avg Retrieval / Exec Latency | Constraint Violations | Notes |
| --- | --- | --- | --- |
| Baseline A (Keyword Search) | `16 ms` | `0` (post-kernel filter) | Single-mode lexical match |
| Baseline C (V2 Hybrid RAG) | `15 ms` | `0` | Keyword + vector + RRF |
| System D (V3 Cognitive Executive) | `19 ms` | `0` | Attention + Context + Memory + Taste Twin + 9-Agent Council + GenieReflect + GenieTrust (`6` verified candidates, `27` proposals) |

## Reproducible Artifacts
- `npm run eval:v2` -> `eval/v2_results.json`, `eval/v2_ablation.csv`
- `npm run eval:v3` -> `eval/v3_results.json`, `eval/v3_benchmarks.csv`

## Limitations & Scientific Honesty
- The 1,200 V3 cases and 600 V2 cases validate deterministic invariants, security boundaries, and latency in an automated harness; they do not represent large-scale live human user studies.
- ETA prediction and merchant demand baselines use synthetic/seed data until production order volume accumulates.

