import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { hybridSearchDishes } from "../../rag/hybrid";
import type { UserProfile } from "../../types";

export interface GraphEntity {
  id: string;
  user_id: string | null;
  entity_type: string;
  entity_key: string;
  label: string;
}

export interface GraphEdgeInput {
  user_id: string;
  from_type: string;
  from_key: string;
  from_label: string;
  rel_type:
    | "PREFERS"
    | "DISLIKES"
    | "ORDERED"
    | "EXPERIENCED"
    | "CONTAINS"
    | "SIMILAR_TO"
    | "AVAILABLE_AT"
    | "DERIVED_FROM";
  to_type: string;
  to_key: string;
  to_label: string;
  weight?: number;
  evidence_ref?: string;
}

async function upsertEntity(
  userId: string | null,
  entityType: string,
  entityKey: string,
  label: string
): Promise<string> {
  const db = await ensureDatabaseReady();
  const id = `ge_${crypto.createHash("sha256").update(`${userId || "global"}:${entityType}:${entityKey}`).digest("hex").slice(0, 14)}`;
  await db.run(
    `INSERT INTO graph_entities (id, user_id, entity_type, entity_key, label, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, '{}', ?) ON CONFLICT (id) DO NOTHING`,
    [id, userId, entityType, entityKey, label, new Date().toISOString()]
  );
  return id;
}

export async function recordTemporalGraphEdge(input: GraphEdgeInput): Promise<string> {
  const db = await ensureDatabaseReady();
  const fromId = await upsertEntity(input.user_id, input.from_type, input.from_key, input.from_label);
  const toId = await upsertEntity(input.user_id, input.to_type, input.to_key, input.to_label);
  const id = `gr_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO graph_relationships (
      id, user_id, from_entity_id, to_entity_id, rel_type, weight,
      source, verification_status, valid_from, evidence_ref, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'cognitive_graph', 'VERIFIED', ?, ?, ?)`,
    [id, input.user_id, fromId, toId, input.rel_type, input.weight ?? 1.0, now, input.evidence_ref ?? null, now]
  );
  return id;
}

/**
 * Temporal Personalized GraphRAG:
 * Combines strict user-isolated graph traversal (e.g. "similar to meals I enjoyed,
 * from restaurants I haven't tried") with safety-filtered Hybrid RAG retrieval.
 */
export async function searchTemporalGraphRag(
  user: UserProfile,
  options: { query: string; exclude_tried_restaurants?: boolean; limit?: number }
) {
  const db = await ensureDatabaseReady();
  const limit = Math.min(12, Math.max(1, options.limit ?? 6));

  // Private subgraph lookup (strictly user_id scoped)
  const edges = await db.all<{
    rel_type: string;
    to_label: string;
    to_type: string;
    valid_from: string;
  }>(
    `SELECT r.rel_type, e.label AS to_label, e.entity_type AS to_type, r.valid_from
     FROM graph_relationships r
     JOIN graph_entities e ON e.id = r.to_entity_id
     WHERE r.user_id = ?
     ORDER BY r.valid_from DESC LIMIT 20`,
    [user.id]
  );

  const triedRestIds = new Set<string>();
  if (options.exclude_tried_restaurants) {
    const pastOrders = await db.all<{ restaurant_id: string }>(
      "SELECT DISTINCT restaurant_id FROM orders WHERE user_id = ?",
      [user.id]
    );
    for (const o of pastOrders) triedRestIds.add(o.restaurant_id);
  }

  const preferredTokens = edges
    .filter((e) => e.rel_type === "PREFERS" || e.rel_type === "EXPERIENCED")
    .map((e) => e.to_label)
    .slice(0, 3)
    .join(" ");

  const rag = await hybridSearchDishes(user, {
    query: `${options.query} ${preferredTokens}`.trim(),
    city: user.default_city,
    open_only: true,
    limit: 25,
  });

  const filtered = rag.results.filter((r) => !triedRestIds.has(r.restaurant_id)).slice(0, limit);

  return {
    query: options.query,
    graph_context_edges: edges.length,
    excluded_tried_restaurants: triedRestIds.size,
    evidence_paths: edges.slice(0, 5).map((e) => `USER -[${e.rel_type}]-> ${e.to_label} (${e.valid_from.slice(0, 10)})`),
    results: filtered,
    latency_ms: rag.retrieval_latency_ms,
  };
}
