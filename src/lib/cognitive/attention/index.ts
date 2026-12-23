import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface AttentionItem {
  id: string;
  tier: "MANDATORY_CONSTRAINT" | "WORKING_CONTEXT" | "RELEVANT_MEMORY" | "OPTIONAL" | "IRRELEVANT";
  label: string;
  text: string;
  score: number;
  est_tokens: number;
}

export interface AttentionCompressionResult {
  snapshot_id: string;
  selected: AttentionItem[];
  dropped_count: number;
  tokens_before: number;
  tokens_after: number;
  compression_ratio: number;
  conflicts: string[];
}

function approxTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * GenieAttention: Selective Cognitive Attention & Context Compression.
 * HARD GUARANTEE: MANDATORY_CONSTRAINT items are NEVER dropped by token compression.
 */
export async function applySelectiveAttention(
  userId: string,
  requestId: string,
  items: Omit<AttentionItem, "est_tokens">[],
  tokenBudget = 320
): Promise<AttentionCompressionResult> {
  const weighted: AttentionItem[] = items.map((it) => ({
    ...it,
    est_tokens: approxTokens(`${it.label}: ${it.text}`),
  }));

  const tokensBefore = weighted.reduce((s, i) => s + i.est_tokens, 0);

  // Deduplicate by normalized text
  const seen = new Set<string>();
  const unique: AttentionItem[] = [];
  for (const it of weighted) {
    const key = `${it.tier}:${it.text.trim().toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(it);
    }
  }

  // Always retain ALL mandatory constraints first
  const mandatory = unique.filter((i) => i.tier === "MANDATORY_CONSTRAINT");
  const others = unique
    .filter((i) => i.tier !== "MANDATORY_CONSTRAINT" && i.tier !== "IRRELEVANT")
    .sort((a, b) => b.score - a.score);

  const selected: AttentionItem[] = [...mandatory];
  let usedTokens = mandatory.reduce((s, i) => s + i.est_tokens, 0);

  for (const item of others) {
    if (usedTokens + item.est_tokens <= tokenBudget || selected.length < mandatory.length + 2) {
      selected.push(item);
      usedTokens += item.est_tokens;
    }
  }

  const droppedCount = Math.max(0, weighted.length - selected.length);
  const conflicts: string[] = [];
  const hasQuick = selected.some((i) => /quick|fast/i.test(i.text));
  const hasSlow = selected.some((i) => /slow|elaborate|feast/i.test(i.text));
  if (hasQuick && hasSlow) conflicts.push("Conflicting pace preference (quick vs elaborate meal).");

  const db = await ensureDatabaseReady();
  const snapshotId = `attn_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO attention_snapshots (
      id, user_id, request_id, tokens_before, tokens_after,
      selected_json, dropped_count, conflicts_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      snapshotId,
      userId,
      requestId,
      tokensBefore,
      usedTokens,
      JSON.stringify(selected.map((s) => ({ id: s.id, tier: s.tier, label: s.label, score: s.score }))),
      droppedCount,
      JSON.stringify(conflicts),
      new Date().toISOString(),
    ]
  );

  return {
    snapshot_id: snapshotId,
    selected,
    dropped_count: droppedCount,
    tokens_before: tokensBefore,
    tokens_after: usedTokens,
    compression_ratio: tokensBefore > 0 ? Number((usedTokens / tokensBefore).toFixed(2)) : 1,
    conflicts,
  };
}
