import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { redactSecrets } from "../../security/genieguard";

export type CognitiveEventType =
  | "USER_REQUEST_RECEIVED"
  | "CONTEXT_UPDATED"
  | "GOAL_CREATED"
  | "GOAL_UPDATED"
  | "MEMORY_RETRIEVED"
  | "MEMORY_CONFLICT_DETECTED"
  | "KNOWLEDGE_GAP_DETECTED"
  | "PLAN_GENERATED"
  | "TASK_STARTED"
  | "TASK_COMPLETED"
  | "TASK_FAILED"
  | "AGENT_PROPOSAL_CREATED"
  | "SIMULATION_COMPLETED"
  | "VERIFICATION_FAILED"
  | "VERIFICATION_PASSED"
  | "USER_CONFIRMATION_REQUIRED"
  | "ACTION_EXECUTED"
  | "FEEDBACK_RECEIVED"
  | "PREFERENCE_UPDATED"
  | "ROUTINE_DETECTED"
  | "SECURITY_EVENT_DETECTED"
  | "RECOVERY_TRIGGERED";

export interface CognitiveBusEvent {
  id: string;
  correlation_id: string;
  user_id: string;
  event_type: CognitiveEventType;
  payload: Record<string, unknown>;
  status: "PENDING" | "PUBLISHED" | "PROCESSED" | "DEAD_LETTER";
  created_at: string;
}

/**
 * Durable PostgreSQL/SQLite-backed Cognitive Event Bus using an outbox table.
 * Enforces user isolation, idempotent dedup keys, and secret redaction.
 */
export async function publishCognitiveEvent(input: {
  user_id: string;
  correlation_id: string;
  event_type: CognitiveEventType;
  payload?: Record<string, unknown>;
  dedup_key?: string;
}): Promise<{ published: boolean; deduplicated: boolean; event_id?: string }> {
  const db = await ensureDatabaseReady();
  const id = `ce_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const safePayloadStr = redactSecrets(JSON.stringify(input.payload || {})).slice(0, 2000);

  if (input.dedup_key) {
    const existing = await db.get<{ id: string }>(
      "SELECT id FROM cognitive_event_outbox WHERE user_id = ? AND dedup_key = ?",
      [input.user_id, input.dedup_key]
    );
    if (existing) {
      return { published: false, deduplicated: true, event_id: existing.id };
    }
  }

  await db.run(
    `INSERT INTO cognitive_event_outbox (
      id, correlation_id, user_id, event_type, payload_json, status, dedup_key, attempts, created_at
    ) VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?, 1, ?)`,
    [
      id,
      input.correlation_id,
      input.user_id,
      input.event_type,
      safePayloadStr,
      input.dedup_key ?? null,
      now,
    ]
  );

  return { published: true, deduplicated: false, event_id: id };
}

export async function listCognitiveEvents(
  userId: string,
  options: { correlation_id?: string; event_type?: CognitiveEventType; limit?: number } = {}
): Promise<CognitiveBusEvent[]> {
  const db = await ensureDatabaseReady();
  const limit = Math.min(100, Math.max(1, options.limit ?? 25));

  const clauses = ["user_id = ?"];
  const params: Array<string | number> = [userId];
  if (options.correlation_id) {
    clauses.push("correlation_id = ?");
    params.push(options.correlation_id);
  }
  if (options.event_type) {
    clauses.push("event_type = ?");
    params.push(options.event_type);
  }
  params.push(limit);

  const rows = await db.all<{
    id: string;
    correlation_id: string;
    user_id: string;
    event_type: CognitiveEventType;
    payload_json: string;
    status: CognitiveBusEvent["status"];
    created_at: string;
  }>(
    `SELECT id, correlation_id, user_id, event_type, payload_json, status, created_at
     FROM cognitive_event_outbox WHERE ${clauses.join(" AND ")}
     ORDER BY created_at DESC LIMIT ?`,
    params
  );

  return rows.map((r) => ({
    id: r.id,
    correlation_id: r.correlation_id,
    user_id: r.user_id,
    event_type: r.event_type,
    payload: JSON.parse(r.payload_json || "{}"),
    status: r.status,
    created_at: r.created_at,
  }));
}
