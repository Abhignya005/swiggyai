import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { computeLocalEmbedding, cosineSimilarity } from "../../rag/hybrid";
import { fenceUntrustedText, sanitizeUntrustedText } from "../../policy/sanitizer";
import { classifyInputRisk, recordSecurityEvent } from "../../security/genieguard";
import { isConsentGranted } from "../core/consent";
import type { MemoryRecord, MemoryType } from "../core/types";

interface MemoryRow {
  id: string;
  user_id: string;
  memory_type: MemoryType;
  title: string;
  content: string;
  structured_json: string;
  source: string;
  confidence: number;
  consent_scope: string;
  related_entity_ids_json: string;
  embedding_json: string;
  event_at: string;
  expires_at: string | null;
  last_accessed_at: string;
  version: number;
  created_at: string;
}

function mapMemoryRow(row: MemoryRow, score?: number): MemoryRecord {
  return {
    id: row.id,
    user_id: row.user_id,
    memory_type: row.memory_type,
    title: row.title,
    content: row.content,
    structured: JSON.parse(row.structured_json || "{}"),
    source: row.source,
    confidence: Number(row.confidence ?? 0.8),
    consent_scope: row.consent_scope,
    related_entity_ids: JSON.parse(row.related_entity_ids_json || "[]"),
    event_at: row.event_at,
    expires_at: row.expires_at,
    last_accessed_at: row.last_accessed_at,
    version: Number(row.version ?? 1),
    created_at: row.created_at,
    score,
  };
}

export async function storeCognitiveMemory(input: {
  user_id: string;
  memory_type: MemoryType;
  title: string;
  content: string;
  structured?: Record<string, unknown>;
  source?: string;
  confidence?: number;
  related_entity_ids?: string[];
  event_at?: string;
  expires_at?: string | null;
}): Promise<{ stored: boolean; memory?: MemoryRecord; blocked_reason?: string }> {
  if (!(await isConsentGranted(input.user_id, "episodic_memory"))) {
    return { stored: false, blocked_reason: "EPISODIC_MEMORY_CONSENT_DISABLED" };
  }

  // GenieGuard: screen memory content against persistent prompt injection / poisoning
  const risk = classifyInputRisk(`${input.title} ${input.content}`);
  if (risk.risk_score >= 0.6) {
    await recordSecurityEvent({
      trace_id: `mem_${crypto.randomUUID().slice(0, 8)}`,
      user_id: input.user_id,
      threat_category: "MEMORY_POISONING",
      severity: risk.severity,
      detection_source: "cognitive_memory_guard",
      enforcement_decision: "BLOCK",
      detail: `Blocked high-risk memory injection patterns: ${risk.patterns.join(", ")}`,
    });
    return { stored: false, blocked_reason: "MEMORY_POISONING_BLOCKED" };
  }

  const cleanTitle = sanitizeUntrustedText(input.title).sanitized.slice(0, 140);
  const cleanContent = sanitizeUntrustedText(input.content).sanitized.slice(0, 600);
  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();

  // Deduplicate identical title + type for same user
  const existing = await db.get<MemoryRow>(
    "SELECT * FROM cognitive_memories WHERE user_id = ? AND memory_type = ? AND title = ?",
    [input.user_id, input.memory_type, cleanTitle]
  );
  const embedding = computeLocalEmbedding(`${cleanTitle} ${cleanContent}`);

  if (existing) {
    const nextVersion = Number(existing.version ?? 1) + 1;
    await db.run(
      `UPDATE cognitive_memories SET
        content = ?, structured_json = ?, confidence = ?,
        related_entity_ids_json = ?, embedding_json = ?,
        last_accessed_at = ?, version = ?
       WHERE id = ? AND user_id = ?`,
      [
        cleanContent,
        JSON.stringify(input.structured || {}),
        Math.min(1, input.confidence ?? 0.85),
        JSON.stringify(input.related_entity_ids || []),
        JSON.stringify(embedding),
        now,
        nextVersion,
        existing.id,
        input.user_id,
      ]
    );
    const updated = await db.get<MemoryRow>(
      "SELECT * FROM cognitive_memories WHERE id = ? AND user_id = ?",
      [existing.id, input.user_id]
    );
    return { stored: true, memory: updated ? mapMemoryRow(updated) : undefined };
  }

  const id = `mem_${crypto.randomUUID().slice(0, 12)}`;
  await db.run(
    `INSERT INTO cognitive_memories (
      id, user_id, memory_type, title, content, structured_json, source,
      confidence, consent_scope, related_entity_ids_json, embedding_json,
      event_at, expires_at, last_accessed_at, version, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'episodic_memory', ?, ?, ?, ?, ?, 1, ?)`,
    [
      id,
      input.user_id,
      input.memory_type,
      cleanTitle,
      cleanContent,
      JSON.stringify(input.structured || {}),
      input.source || "user",
      Math.min(1, input.confidence ?? 0.85),
      JSON.stringify(input.related_entity_ids || []),
      JSON.stringify(embedding),
      input.event_at || now,
      input.expires_at ?? null,
      now,
      now,
    ]
  );

  const created = await db.get<MemoryRow>(
    "SELECT * FROM cognitive_memories WHERE id = ? AND user_id = ?",
    [id, input.user_id]
  );
  return { stored: true, memory: created ? mapMemoryRow(created) : undefined };
}

export async function searchCognitiveMemories(
  userId: string,
  options: { query?: string; memory_type?: MemoryType; limit?: number } = {}
): Promise<MemoryRecord[]> {
  if (!(await isConsentGranted(userId, "episodic_memory"))) return [];
  const db = await ensureDatabaseReady();
  const limit = Math.min(50, Math.max(1, options.limit ?? 15));
  const nowIso = new Date().toISOString();

  const rows = options.memory_type
    ? await db.all<MemoryRow>(
        `SELECT * FROM cognitive_memories
         WHERE user_id = ? AND memory_type = ? AND (expires_at IS NULL OR expires_at > ?)
         ORDER BY event_at DESC LIMIT 100`,
        [userId, options.memory_type, nowIso]
      )
    : await db.all<MemoryRow>(
        `SELECT * FROM cognitive_memories
         WHERE user_id = ? AND (expires_at IS NULL OR expires_at > ?)
         ORDER BY event_at DESC LIMIT 100`,
        [userId, nowIso]
      );

  const qVec = options.query ? computeLocalEmbedding(options.query) : null;
  const nowMs = Date.now();

  const scored = rows.map((row) => {
    let sim = 0.5;
    if (qVec) {
      const mVec = JSON.parse(row.embedding_json || "[]") as number[];
      sim = cosineSimilarity(qVec, mVec);
      if (
        options.query &&
        `${row.title} ${row.content}`.toLowerCase().includes(options.query.toLowerCase())
      ) {
        sim += 0.35;
      }
    }
    const ageDays = Math.max(0, (nowMs - new Date(row.event_at).getTime()) / 86_400_000);
    const recency = Math.exp(-ageDays / 30);
    const totalScore = Number((sim * 0.7 + recency * 0.2 + Number(row.confidence) * 0.1).toFixed(4));
    return mapMemoryRow(row, totalScore);
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return scored.slice(0, limit);
}

export async function deleteCognitiveMemory(
  userId: string,
  memoryId?: string
): Promise<{ deleted: number; note: string }> {
  const db = await ensureDatabaseReady();
  if (memoryId) {
    const res = await db.run(
      "DELETE FROM cognitive_memories WHERE id = ? AND user_id = ?",
      [memoryId, userId]
    );
    return {
      deleted: res.changes,
      note: "Deleted record and associated embedding vector from active database.",
    };
  }
  const res = await db.run("DELETE FROM cognitive_memories WHERE user_id = ?", [userId]);
  return {
    deleted: res.changes,
    note: "Cleared all active cognitive memories for user (point-in-time DB backups follow provider retention).",
  };
}

/**
 * Formats retrieved memories strictly as untrusted fenced data for LLM prompts.
 */
export function formatFencedMemories(memories: MemoryRecord[]): string {
  if (memories.length === 0) return "No relevant prior memories.";
  return memories
    .map((m) =>
      JSON.stringify(
        fenceUntrustedText(
          `[memory:${m.memory_type}:${m.id}] ${m.title} — ${m.content} (${m.event_at.slice(0, 10)})`
        )
      )
    )
    .join("\n");
}
