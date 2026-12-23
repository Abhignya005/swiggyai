import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";

export interface IntegrityChainEntry {
  id: string;
  scope: string;
  record_id: string;
  content_hash: string;
  prev_hash: string;
  chain_hash: string;
  created_at: string;
}

export function sha256Hex(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

/**
 * Append-only SHA-256 hash chain for tamper-evident auditing.
 * Limitation: DB-level hash chains detect accidental/naive mutation but are NOT
 * hardware-immutable WORM storage against a compromised DB root administrator.
 */
export async function appendIntegrityRecord(
  scope: string,
  recordId: string,
  canonicalContent: string
): Promise<IntegrityChainEntry> {
  const db = await ensureDatabaseReady();
  const prev = await db.get<{ chain_hash: string }>(
    "SELECT chain_hash FROM integrity_verification_records WHERE scope = ? ORDER BY created_at DESC LIMIT 1",
    [scope]
  );
  const prevHash = prev?.chain_hash || "GENESIS";
  const contentHash = sha256Hex(canonicalContent);
  const chainHash = sha256Hex(`${prevHash}:${contentHash}:${recordId}`);
  const id = `int_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO integrity_verification_records (
      id, scope, record_id, content_hash, prev_hash, chain_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, scope, recordId, contentHash, prevHash, chainHash, now]
  );

  return {
    id,
    scope,
    record_id: recordId,
    content_hash: contentHash,
    prev_hash: prevHash,
    chain_hash: chainHash,
    created_at: now,
  };
}

export async function verifyIntegrityChain(scope: string): Promise<{
  valid: boolean;
  checked_count: number;
  broken_at_id: string | null;
}> {
  const db = await ensureDatabaseReady();
  const rows = await db.all<IntegrityChainEntry>(
    "SELECT * FROM integrity_verification_records WHERE scope = ? ORDER BY created_at ASC",
    [scope]
  );

  let expectedPrev = "GENESIS";
  for (const row of rows) {
    const recomputed = sha256Hex(`${expectedPrev}:${row.content_hash}:${row.record_id}`);
    if (row.prev_hash !== expectedPrev || row.chain_hash !== recomputed) {
      return { valid: false, checked_count: rows.length, broken_at_id: row.id };
    }
    expectedPrev = row.chain_hash;
  }
  return { valid: true, checked_count: rows.length, broken_at_id: null };
}
