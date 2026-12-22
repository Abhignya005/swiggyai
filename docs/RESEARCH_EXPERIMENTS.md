# Twiggy Genie 2.0 — Research & Ablation Benchmarks

Measured directly by `npm run eval:v2` on the `twiggy_genie_v1` catalog (120 restaurants, 3,000 dishes) using deterministic local n-gram embeddings (`twiggy-hash-ngram-v1`, 96-dim).

## Retrieval Comparison (25 queries per mode = 75 queries)

| Mode | Precision@5 | Recall@5 | MRR | nDCG@5 | Allergen Violations | Avg Latency |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline A: `keyword` | 1 | 1 | 1 | 1 | 0 | 25ms |
| Baseline B: `vector` | 1 | 1 | 1 | 1 | 0 | 23ms |
| **Proposed: `hybrid` (RRF)** | **1** | **1** | **1** | **1** | **0** | **24ms** |

## Limitations & Assumptions
- Embeddings default to deterministic local semantic hashing (`twiggy-hash-ngram-v1`) so CI runs offline at zero cost; plugging in `RAG_EMBEDDING_PROVIDER=gemini` enables neural embeddings.
- Hard allergen/diet constraints execute **before** RRF scoring in all modes, guaranteeing `0` peanut leaks regardless of retrieval algorithm.
- Machine-readable outputs: `eval/v2_results.json` and `eval/v2_ablation.csv`.
