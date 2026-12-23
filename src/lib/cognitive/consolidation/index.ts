import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { isConsentGranted } from "../core/consent";
import { publishCognitiveEvent } from "../event-bus";
import { searchCognitiveMemories } from "../memory";

export interface ConsolidationResult {
  ran: boolean;
  reason?: string;
  patterns_found: number;
  conflicts_found: number;
  records: Array<{
    id: string;
    pattern_type: string;
    derived_summary: string;
    confidence: number;
    source_memory_ids: string[];
  }>;
}

/**
 * GenieDream: Offline Memory Consolidation.
 * Aggregates consented experiences into traceable soft patterns & detects conflicts.
 * Never alters mandatory dietary or allergen restrictions.
 */
export async function runMemoryConsolidation(userId: string): Promise<ConsolidationResult> {
  if (!(await isConsentGranted(userId, "episodic_memory"))) {
    return {
      ran: false,
      reason: "EPISODIC_MEMORY_CONSENT_DISABLED",
      patterns_found: 0,
      conflicts_found: 0,
      records: [],
    };
  }

  const db = await ensureDatabaseReady();
  const memories = await searchCognitiveMemories(userId, { limit: 50 });
  const now = new Date().toISOString();

  // Detect recurring keyword patterns (e.g., paneer, biryani, dosa, spicy)
  const buckets: Record<string, string[]> = {};
  const keywords = ["paneer", "biryani", "dosa", "thai", "spicy", "sweet", "khichdi"];
  for (const m of memories) {
    if (m.memory_type === "NEGATIVE") continue;
    const text = `${m.title} ${m.content}`.toLowerCase();
    for (const kw of keywords) {
      if (text.includes(kw)) {
        buckets[kw] = buckets[kw] || [];
        buckets[kw].push(m.id);
      }
    }
  }

  const created: ConsolidationResult["records"] = [];
  for (const [kw, ids] of Object.entries(buckets)) {
    if (ids.length >= 2) {
      const id = `mcon_${crypto.randomUUID().slice(0, 10)}`;
      const confidence = Math.min(0.9, Number((0.45 + ids.length * 0.1).toFixed(2)));
      const summary = `Inferred preference for "${kw}" supported by ${ids.length} saved experience(s) (never modifies hard diet/allergen rules).`;
      await db.run(
        `INSERT INTO memory_consolidation_records (
          id, user_id, source_memory_ids_json, pattern_type, derived_summary, confidence, status, created_at
        ) VALUES (?, ?, ?, 'REPEATED_AFFINITY', ?, ?, 'ACTIVE', ?)`,
        [id, userId, JSON.stringify(ids), summary, confidence, now]
      );
      created.push({
        id,
        pattern_type: "REPEATED_AFFINITY",
        derived_summary: summary,
        confidence,
        source_memory_ids: ids,
      });
    }
  }

  // Detect contradictions (same dish/topic in both EPISODIC positive and NEGATIVE memory)
  const positives = memories.filter((m) => m.memory_type === "EPISODIC" || m.memory_type === "SEMANTIC");
  const negatives = memories.filter((m) => m.memory_type === "NEGATIVE");
  let conflictsFound = 0;

  for (const pos of positives) {
    for (const neg of negatives) {
      const pText = pos.title.toLowerCase();
      const nText = neg.title.toLowerCase();
      if (
        keywords.some((kw) => pText.includes(kw) && nText.includes(kw))
      ) {
        conflictsFound++;
        await db.run(
          `INSERT INTO memory_conflicts (
            id, user_id, memory_a_id, memory_b_id, description, resolution, created_at
          ) VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`,
          [
            `mcf_${crypto.randomUUID().slice(0, 10)}`,
            userId,
            pos.id,
            neg.id,
            `Possible conflict between "${pos.title}" and "${neg.title}".`,
            now,
          ]
        );
        await publishCognitiveEvent({
          user_id: userId,
          correlation_id: pos.id,
          event_type: "MEMORY_CONFLICT_DETECTED",
          payload: { memory_a_id: pos.id, memory_b_id: neg.id },
        });
        break;
      }
    }
  }

  return {
    ran: true,
    patterns_found: created.length,
    conflicts_found: conflictsFound,
    records: created,
  };
}

export async function revertConsolidationRecord(userId: string, recordId: string): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    "UPDATE memory_consolidation_records SET status = 'REVERTED' WHERE id = ? AND user_id = ?",
    [recordId, userId]
  );
  return res.changes > 0;
}
