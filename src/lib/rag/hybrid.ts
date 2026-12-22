import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import { evaluateDishGuardrails, calculateEtaBreakdown } from "../policy/engine";
import { fenceUntrustedText } from "../policy/sanitizer";
import type { AllergenTag, DishDietTag, SpiceLevel, UserProfile, WeatherCondition } from "../types";

export const LOCAL_EMBEDDING_MODEL = "twiggy-hash-ngram-v1";
export const LOCAL_EMBEDDING_DIM = 96;

/**
 * Deterministic normalized n-gram semantic hashing vector (zero external cost/network).
 * Used as default CI/offline model AND fallback when external embedding API is unavailable.
 */
export function computeLocalEmbedding(text: string): number[] {
  const vec = new Float64Array(LOCAL_EMBEDDING_DIM);
  const normalized = text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^a-z0-9\u0900-\u097F\u0C00-\u0C7F\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return Array.from(vec);

  const tokens = normalized.split(" ").filter((t) => t.length >= 2);
  const features: Array<{ f: string; w: number }> = [];

  for (const tok of tokens) {
    features.push({ f: `w:${tok}`, w: 2.0 });
    // Synonym-aware cross-lingual food concept buckets
    if (/jain|sattvic|no-onion|pyaaz|lahsun/.test(tok)) features.push({ f: "c:jain", w: 2.5 });
    if (/spicy|teekha|fiery|chilli|mirchi|guntur|karam/.test(tok)) features.push({ f: "c:spicy", w: 2.2 });
    if (/sweet|mithai|dessert|jamun|lassi/.test(tok)) features.push({ f: "c:sweet", w: 2.2 });
    if (/rice|biryani|pulao|khichdi/.test(tok)) features.push({ f: "c:rice", w: 1.8 });
    if (/paneer|cheese|cottage|creamy/.test(tok)) features.push({ f: "c:paneer", w: 2.0 });
    if (/dal|lentil|protein|chana|rajma|tofu/.test(tok)) features.push({ f: "c:protein", w: 1.8 });
    if (/dosa|idli|south|sambar|tiffins?/.test(tok)) features.push({ f: "c:south", w: 2.0 });
    if (/vegan|dairy-free|plant/.test(tok)) features.push({ f: "c:vegan", w: 2.0 });
    if (/thai|asian|noodle|hakka|teriyaki|chinese/.test(tok)) features.push({ f: "c:asian", w: 2.0 });
    if (/pizza|pasta|italian|margherita/.test(tok)) features.push({ f: "c:italian", w: 2.0 });
    if (/party|feast|platter|family|bucket/.test(tok)) features.push({ f: "c:platter", w: 2.2 });
    // Character 3-grams for fuzzy/typo resilience
    for (let i = 0; i <= tok.length - 3; i++) {
      features.push({ f: `g:${tok.slice(i, i + 3)}`, w: 0.45 });
    }
  }

  for (const { f, w } of features) {
    const h = crypto.createHash("sha256").update(f).digest();
    const idx = h.readUInt16BE(0) % LOCAL_EMBEDDING_DIM;
    const sign = (h[2] & 1) === 0 ? 1 : -1;
    vec[idx] += sign * w;
  }

  let norm = 0;
  for (let i = 0; i < LOCAL_EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < LOCAL_EMBEDDING_DIM; i++) vec[i] = Number((vec[i] / norm).toFixed(5));
  }
  return Array.from(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Optional Gemini embedding call (falls back to deterministic local embedding).
 */
export async function embedText(text: string): Promise<{
  vector: number[];
  model: string;
  dim: number;
}> {
  const neuralEnabled =
    process.env.ENABLE_NEURAL_EMBEDDINGS === "true" ||
    process.env.RAG_EMBEDDING_PROVIDER === "gemini";
  if (neuralEnabled && process.env.GEMINI_API_KEY?.trim()) {
    try {
      const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || "text-embedding-004";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY.trim(),
          },
          body: JSON.stringify({ content: { parts: [{ text }] } }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as { embedding?: { values?: number[] } };
        const vals = json.embedding?.values;
        if (Array.isArray(vals) && vals.length > 0) {
          return { vector: vals, model, dim: vals.length };
        }
      }
    } catch {
      // Fall back cleanly to local deterministic embedding
    }
  }
  const vector = computeLocalEmbedding(text);
  return { vector, model: LOCAL_EMBEDDING_MODEL, dim: vector.length };
}

/**
 * Batched, content-hash-deduplicated RAG ingestion over sanitized approved records ONLY.
 * Never embeds raw_description, credentials, or user PII.
 */
export async function ingestCatalogEmbeddings(): Promise<{
  model: string;
  dim: number;
  restaurants_indexed: number;
  dishes_indexed: number;
  skipped_unchanged: number;
}> {
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();

  const existingRows = await db.all<{ source_type: string; source_id: string; content_hash: string }>(
    `SELECT source_type, source_id, content_hash FROM embeddings WHERE embedding_model = ?`,
    [LOCAL_EMBEDDING_MODEL]
  );
  const existingMap = new Map(existingRows.map((r) => [`${r.source_type}:${r.source_id}`, r.content_hash]));

  const restaurants = await db.all<{
    id: string;
    name: string;
    city: string;
    area: string;
    cuisines_json: string;
    sanitized_description: string;
    is_pure_veg: number;
    is_jain_friendly: number;
  }>(`SELECT id, name, city, area, cuisines_json, sanitized_description, is_pure_veg, is_jain_friendly FROM restaurants`);

  const dishes = await db.all<{
    id: string;
    restaurant_id: string;
    name: string;
    category: string;
    diet_tag: string;
    spice_level: string;
    tags_json: string;
    sanitized_description: string;
  }>(`SELECT id, restaurant_id, name, category, diet_tag, spice_level, tags_json, sanitized_description FROM dishes`);

  const toUpsert: Array<{
    id: string;
    source_type: "restaurant" | "dish";
    source_id: string;
    content_text: string;
    content_hash: string;
    vector: number[];
  }> = [];

  let skipped = 0;
  let restIndexed = 0;
  let dishIndexed = 0;

  for (const r of restaurants) {
    const text = `${r.name} ${r.city} ${r.area} ${JSON.parse(r.cuisines_json || "[]").join(" ")} ${r.is_jain_friendly ? "jain no-onion-garlic" : ""} ${r.is_pure_veg ? "pure veg" : ""} ${r.sanitized_description}`;
    const hash = crypto.createHash("sha256").update(text).digest("hex");
    if (existingMap.get(`restaurant:${r.id}`) === hash) {
      skipped++;
      continue;
    }
    toUpsert.push({
      id: `emb_rest_${r.id}`,
      source_type: "restaurant",
      source_id: r.id,
      content_text: text.slice(0, 500),
      content_hash: hash,
      vector: computeLocalEmbedding(text),
    });
    restIndexed++;
  }

  for (const d of dishes) {
    const tags = (JSON.parse(d.tags_json || "[]") as string[]).join(" ");
    const text = `${d.name} ${d.category} ${d.diet_tag} ${d.spice_level} ${tags} ${d.sanitized_description}`;
    const hash = crypto.createHash("sha256").update(text).digest("hex");
    if (existingMap.get(`dish:${d.id}`) === hash) {
      skipped++;
      continue;
    }
    toUpsert.push({
      id: `emb_dish_${d.id}`,
      source_type: "dish",
      source_id: d.id,
      content_text: text.slice(0, 500),
      content_hash: hash,
      vector: computeLocalEmbedding(text),
    });
    dishIndexed++;
  }

  await withTransaction(async (tx) => {
    const BATCH = 100;
    for (let i = 0; i < toUpsert.length; i += BATCH) {
      const slice = toUpsert.slice(i, i + BATCH);
      const placeholders = slice
        .map(() => `(?, ?, ?, ?, ?, ?, ?, 1, ?, '{}', ?)`)
        .join(", ");
      const params: Array<string | number> = [];
      for (const e of slice) {
        params.push(
          e.id,
          e.source_type,
          e.source_id,
          e.content_text,
          e.content_hash,
          LOCAL_EMBEDDING_MODEL,
          LOCAL_EMBEDDING_DIM,
          JSON.stringify(e.vector),
          now
        );
      }
      await tx.run(
        `INSERT INTO embeddings (
          id, source_type, source_id, content_text, content_hash,
          embedding_model, embedding_dim, embedding_version, vector_json, metadata_json, updated_at
        ) VALUES ${placeholders}
        ON CONFLICT (source_type, source_id, embedding_model) DO UPDATE SET
          content_text = excluded.content_text,
          content_hash = excluded.content_hash,
          vector_json = excluded.vector_json,
          updated_at = excluded.updated_at`,
        params
      );
    }
  });

  return {
    model: LOCAL_EMBEDDING_MODEL,
    dim: LOCAL_EMBEDDING_DIM,
    restaurants_indexed: restIndexed,
    dishes_indexed: dishIndexed,
    skipped_unchanged: skipped,
  };
}

export interface HybridSearchResult {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: DishDietTag;
  spice_level: SpiceLevel;
  allergens: AllergenTag[];
  eta_mins: number;
  is_open: boolean;
  description: string;
  description_fenced: { untrusted_merchant_data: true; text: string };
  keyword_score: number;
  vector_score: number;
  rrf_score: number;
  retrieval_mode: "hybrid" | "keyword" | "vector";
  reason_codes: string[];
}

/**
 * Hybrid RAG Food Discovery combining:
 * 1. Keyword lexical scoring (over sanitized catalog text)
 * 2. Semantic dense vector similarity (from persisted embeddings table)
 * 3. Reciprocal Rank Fusion (RRF, k=60) with deterministic tie-breaking
 * 4. Hard deterministic diet, Jain, allergen, availability, and budget filters
 *    enforced STRICTLY independently of semantic relevance!
 */
export async function hybridSearchDishes(
  user: UserProfile,
  input: {
    query: string;
    city?: string;
    max_price_inr?: number;
    open_only?: boolean;
    limit?: number;
    mode?: "hybrid" | "keyword" | "vector";
    weather_condition?: WeatherCondition;
  }
): Promise<{
  mode: "hybrid" | "keyword" | "vector";
  query: string;
  total_safe_candidates: number;
  retrieval_latency_ms: number;
  results: HybridSearchResult[];
}> {
  const start = Date.now();
  const db = await ensureDatabaseReady();
  const mode = input.mode ?? "hybrid";
  const limit = Math.min(Math.max(input.limit ?? 12, 1), 50);
  const queryText = input.query.trim();
  const queryTokens = queryText
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const queryVec = computeLocalEmbedding(queryText);
  const weather = input.weather_condition ?? "CLEAR";

  const rows = await db.all<{
    id: string;
    restaurant_id: string;
    restaurant_name: string;
    city: string;
    is_open: number;
    avg_prep_mins: number;
    distance_km: number;
    name: string;
    category: string;
    price_inr: number;
    diet_tag: DishDietTag;
    is_jain_compatible: number;
    contains_onion_garlic: number;
    contains_root_veg: number;
    allergens_json: string;
    tags_json: string;
    spice_level: SpiceLevel;
    is_bestseller: number;
    is_available: number;
    sanitized_description: string;
    vector_json: string | null;
  }>(
    `SELECT d.id, d.restaurant_id, r.name AS restaurant_name, r.city, r.is_open,
            r.avg_prep_mins, r.distance_km, d.name, d.category, d.price_inr,
            d.diet_tag, d.is_jain_compatible, d.contains_onion_garlic, d.contains_root_veg,
            d.allergens_json, d.tags_json, d.spice_level, d.is_bestseller, d.is_available,
            d.sanitized_description, e.vector_json
     FROM dishes d
     INNER JOIN restaurants r ON r.id = d.restaurant_id
     LEFT JOIN embeddings e ON e.source_type = 'dish' AND e.source_id = d.id AND e.embedding_model = ?`,
    [LOCAL_EMBEDDING_MODEL]
  );

  // HARD CONSTRAINT FILTER FIRST — semantic relevance can NEVER bypass safety!
  const safeRows: Array<{
    row: (typeof rows)[number];
    kwScore: number;
    vecScore: number;
    etaMins: number;
  }> = [];

  for (const row of rows) {
    if (input.city && row.city.toLowerCase() !== input.city.toLowerCase()) continue;
    if (input.open_only !== false && !row.is_open) continue;
    if (input.max_price_inr !== undefined && row.price_inr > input.max_price_inr) continue;

    const allergens = JSON.parse(row.allergens_json || "[]") as AllergenTag[];
    const tags = JSON.parse(row.tags_json || "[]") as string[];
    const guard = evaluateDishGuardrails(user, {
      name: row.name,
      diet_tag: row.diet_tag,
      is_jain_compatible: Boolean(row.is_jain_compatible),
      contains_onion_garlic: Boolean(row.contains_onion_garlic),
      contains_root_veg: Boolean(row.contains_root_veg),
      allergens,
      tags,
      sanitized_description: row.sanitized_description,
      is_available: Boolean(row.is_available),
    });
    if (guard.status === "BLOCKED") continue;

    const hay = `${row.name} ${row.category} ${tags.join(" ")} ${row.sanitized_description}`.toLowerCase();
    let kwScore = 0;
    for (const tok of queryTokens) {
      if (row.name.toLowerCase().includes(tok)) kwScore += 3;
      else if (hay.includes(tok)) kwScore += 1;
    }

    const docVec = row.vector_json
      ? (JSON.parse(row.vector_json) as number[])
      : computeLocalEmbedding(`${row.name} ${row.category} ${row.diet_tag} ${row.spice_level} ${tags.join(" ")} ${row.sanitized_description}`);
    const vecScore = cosineSimilarity(queryVec, docVec);
    const eta = calculateEtaBreakdown(row.avg_prep_mins, row.distance_km, weather).total_eta_mins;

    safeRows.push({ row, kwScore, vecScore, etaMins: eta });
  }

  // Compute RRF ranks
  const kwRanked = [...safeRows].sort(
    (a, b) => b.kwScore - a.kwScore || a.row.id.localeCompare(b.row.id)
  );
  const vecRanked = [...safeRows].sort(
    (a, b) => b.vecScore - a.vecScore || a.row.id.localeCompare(b.row.id)
  );

  const kwRankMap = new Map<string, number>();
  const vecRankMap = new Map<string, number>();
  kwRanked.forEach((item, idx) => kwRankMap.set(item.row.id, idx + 1));
  vecRanked.forEach((item, idx) => vecRankMap.set(item.row.id, idx + 1));

  const RRF_K = 60;
  const fused = safeRows
    .map((item) => {
      const kr = kwRankMap.get(item.row.id) ?? 9999;
      const vr = vecRankMap.get(item.row.id) ?? 9999;
      const rrf =
        mode === "keyword"
          ? 1 / (RRF_K + kr)
          : mode === "vector"
            ? 1 / (RRF_K + vr)
            : 1 / (RRF_K + kr) + 1 / (RRF_K + vr);
      return { ...item, rrf };
    })
    .sort(
      (a, b) =>
        b.rrf - a.rrf ||
        b.row.is_bestseller - a.row.is_bestseller ||
        a.row.id.localeCompare(b.row.id)
    )
    .slice(0, limit);

  const results: HybridSearchResult[] = fused.map((f) => {
    const reasons: string[] = [];
    if (f.row.is_open) reasons.push("RESTAURANT_OPEN");
    if (user.diet_preference !== "ANY") reasons.push(`MATCHES_DIET_${user.diet_preference}`);
    if (input.max_price_inr !== undefined) reasons.push("WITHIN_BUDGET");
    if (f.kwScore > 0) reasons.push("KEYWORD_MATCH");
    if (f.vecScore > 0.25) reasons.push("SEMANTIC_SIMILARITY");
    if (f.row.is_bestseller) reasons.push("BESTSELLER");

    return {
      dish_id: f.row.id,
      restaurant_id: f.row.restaurant_id,
      restaurant_name: f.row.restaurant_name,
      city: f.row.city,
      name: f.row.name,
      category: f.row.category,
      price_inr: f.row.price_inr,
      diet_tag: f.row.diet_tag,
      spice_level: f.row.spice_level,
      allergens: JSON.parse(f.row.allergens_json || "[]") as AllergenTag[],
      eta_mins: f.etaMins,
      is_open: Boolean(f.row.is_open),
      description: f.row.sanitized_description,
      description_fenced: fenceUntrustedText(f.row.sanitized_description),
      keyword_score: Number(f.kwScore.toFixed(2)),
      vector_score: Number(f.vecScore.toFixed(4)),
      rrf_score: Number(f.rrf.toFixed(5)),
      retrieval_mode: mode,
      reason_codes: reasons,
    };
  });

  return {
    mode,
    query: queryText,
    total_safe_candidates: safeRows.length,
    retrieval_latency_ms: Date.now() - start,
    results,
  };
}

