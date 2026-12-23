import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { upsertPantryItem } from "../../cognitive/pantry";
import { POLICY_INVARIANTS } from "../../security/immune-system";

export interface OfflineSyncOp {
  op_key: string;
  entity_type: "PANTRY_UPSERT" | "CHECKOUT" | "ORDER_PLACE";
  payload: Record<string, unknown>;
}

/**
 * GenieEdge: Idempotent offline mutation reconciliation engine.
 * HARD RULE: Offline checkout / order placement is strictly forbidden.
 */
export async function applyOfflineSyncBatch(
  userId: string,
  ops: OfflineSyncOp[]
): Promise<{
  results: Array<{ op_key: string; status: "APPLIED" | "DUPLICATE_SKIPPED" | "REJECTED"; note?: string }>;
}> {
  const db = await ensureDatabaseReady();
  const results: Array<{ op_key: string; status: "APPLIED" | "DUPLICATE_SKIPPED" | "REJECTED"; note?: string }> = [];

  for (const op of ops.slice(0, 25)) {
    if (
      (op.entity_type === "CHECKOUT" || op.entity_type === "ORDER_PLACE") &&
      !POLICY_INVARIANTS.ALLOW_OFFLINE_CHECKOUT
    ) {
      results.push({
        op_key: op.op_key,
        status: "REJECTED",
        note: "OFFLINE_CHECKOUT_FORBIDDEN: Reconnect to verify live prices and stock before ordering.",
      });
      continue;
    }

    const existing = await db.get<{ id: string }>(
      "SELECT id FROM offline_sync_operations WHERE user_id = ? AND op_key = ?",
      [userId, op.op_key]
    );
    if (existing) {
      results.push({ op_key: op.op_key, status: "DUPLICATE_SKIPPED" });
      continue;
    }

    if (op.entity_type === "PANTRY_UPSERT" && typeof op.payload.name === "string") {
      await upsertPantryItem(userId, {
        name: op.payload.name,
        quantity: typeof op.payload.quantity === "number" ? op.payload.quantity : 1,
        unit: typeof op.payload.unit === "string" ? op.payload.unit : "unit",
        source: "OFFLINE_SYNC",
      });
    }

    await db.run(
      `INSERT INTO offline_sync_operations (
        id, user_id, op_key, entity_type, payload_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, 'APPLIED', ?)`,
      [
        `sync_${crypto.randomUUID().slice(0, 10)}`,
        userId,
        op.op_key,
        op.entity_type,
        JSON.stringify(op.payload),
        new Date().toISOString(),
      ]
    );
    results.push({ op_key: op.op_key, status: "APPLIED" });
  }

  return { results };
}
