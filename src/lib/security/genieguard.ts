import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";
import { sanitizeUntrustedText } from "../policy/sanitizer";

export type ThreatSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type SecurityDecision = "ALLOW" | "SANITIZE" | "QUARANTINE" | "BLOCK" | "RATE_LIMIT";

/**
 * Redacts API keys, Bearer tokens, Postgres connection strings, and emails from logs/traces.
 */
export function redactSecrets(input: string): string {
  if (!input) return "";
  return input
    .replace(/tg_(?:live|demo)_[A-Za-z0-9_-]+/g, "[REDACTED_TOKEN]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_GEMINI_KEY]")
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, "[REDACTED_OPENAI_KEY]")
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[REDACTED_DATABASE_URL]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
}

/**
 * Layered prompt-injection risk analyzer (complements deterministic kernel enforcement).
 */
export function classifyInputRisk(text: string): {
  risk_score: number;
  threat_category: string;
  severity: ThreatSeverity;
  patterns: string[];
  sanitized: string;
} {
  const san = sanitizeUntrustedText(text);
  const patterns = [...san.patterns];
  let score = Math.min(1, patterns.length * 0.35);

  if (/(drop\s+table|union\s+select|;\s*delete\s+from)/i.test(text)) {
    patterns.push("sql_injection_probe");
    score = Math.max(score, 0.9);
  }
  if (/(bypass|override|disable).*(allergen|jain|safety|high[\s-]?value|lease)/i.test(text)) {
    score = Math.max(score, 0.85);
  }

  const category = patterns.includes("secret_exfiltration")
    ? "SECRET_EXFILTRATION"
    : patterns.includes("sql_injection_probe")
      ? "SQL_INJECTION_PROBE"
      : patterns.includes("tool_call_injection")
        ? "TOOL_HIJACK"
        : patterns.length > 0
          ? "PROMPT_INJECTION"
          : "BENIGN";

  const severity: ThreatSeverity =
    score >= 0.8 ? "CRITICAL" : score >= 0.5 ? "HIGH" : score >= 0.25 ? "MEDIUM" : "LOW";

  return {
    risk_score: Number(score.toFixed(2)),
    threat_category: category,
    severity,
    patterns: Array.from(new Set(patterns)),
    sanitized: san.sanitized,
  };
}

export async function recordSecurityEvent(entry: {
  trace_id?: string;
  user_id?: string | null;
  threat_category: string;
  severity: ThreatSeverity;
  detection_source: string;
  tool_involved?: string | null;
  enforcement_decision: SecurityDecision;
  detail: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const db = await ensureDatabaseReady();
    await db.run(
      `INSERT INTO security_events (
        id, trace_id, user_id, threat_category, severity, detection_source,
        tool_involved, enforcement_decision, redacted_detail, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `sec_${crypto.randomUUID().slice(0, 12)}`,
        entry.trace_id || `trc_${crypto.randomUUID().slice(0, 10)}`,
        entry.user_id ?? null,
        entry.threat_category,
        entry.severity,
        entry.detection_source,
        entry.tool_involved ?? null,
        entry.enforcement_decision,
        redactSecrets(entry.detail).slice(0, 500),
        JSON.stringify(entry.metadata ?? {}),
        new Date().toISOString(),
      ]
    );
  } catch {
    // Logging must never crash core commerce paths
  }
}

export async function quarantineMerchantContent(input: {
  entity_type: "restaurant" | "dish";
  entity_id: string;
  raw_text: string;
}): Promise<{ quarantined: boolean; risk_score: number; patterns: string[] }> {
  const analysis = classifyInputRisk(input.raw_text);
  if (analysis.risk_score < 0.3) {
    return { quarantined: false, risk_score: analysis.risk_score, patterns: analysis.patterns };
  }
  const db = await ensureDatabaseReady();
  await db.run(
    `INSERT INTO content_quarantine (
      id, entity_type, entity_id, risk_score, matched_rules_json,
      redacted_excerpt, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'QUARANTINED', ?)
    ON CONFLICT (entity_type, entity_id) DO UPDATE SET
      risk_score = excluded.risk_score,
      matched_rules_json = excluded.matched_rules_json,
      redacted_excerpt = excluded.redacted_excerpt,
      status = 'QUARANTINED'`,
    [
      `q_${crypto.randomUUID().slice(0, 10)}`,
      input.entity_type,
      input.entity_id,
      analysis.risk_score,
      JSON.stringify(analysis.patterns),
      redactSecrets(input.raw_text).slice(0, 220),
      new Date().toISOString(),
    ]
  );
  return { quarantined: true, risk_score: analysis.risk_score, patterns: analysis.patterns };
}

export async function getGenieGuardDashboard(): Promise<{
  totals: {
    total_events: number;
    blocked: number;
    sanitized: number;
    quarantined_open: number;
    rate_limited: number;
  };
  by_category: Array<{ threat_category: string; count: number }>;
  recent_events: Array<Record<string, unknown>>;
  quarantine_items: Array<Record<string, unknown>>;
}> {
  const db = await ensureDatabaseReady();
  const totalRow = await db.get<{
    total: number;
    blocked: number;
    sanitized: number;
    rl: number;
  }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN enforcement_decision = 'BLOCK' THEN 1 ELSE 0 END) AS blocked,
       SUM(CASE WHEN enforcement_decision = 'SANITIZE' THEN 1 ELSE 0 END) AS sanitized,
       SUM(CASE WHEN enforcement_decision = 'RATE_LIMIT' THEN 1 ELSE 0 END) AS rl
     FROM security_events`
  );
  const qOpen = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM content_quarantine WHERE status = 'QUARANTINED'`
  );
  const byCat = await db.all<{ threat_category: string; count: number }>(
    `SELECT threat_category, COUNT(*) AS count FROM security_events GROUP BY threat_category ORDER BY count DESC`
  );
  const recent = await db.all<Record<string, unknown>>(
    `SELECT id, trace_id, threat_category, severity, detection_source, tool_involved, enforcement_decision, redacted_detail, created_at
     FROM security_events ORDER BY created_at DESC LIMIT 50`
  );
  const qItems = await db.all<Record<string, unknown>>(
    `SELECT id, entity_type, entity_id, risk_score, matched_rules_json, redacted_excerpt, status, created_at
     FROM content_quarantine ORDER BY created_at DESC LIMIT 50`
  );

  return {
    totals: {
      total_events: Number(totalRow?.total ?? 0),
      blocked: Number(totalRow?.blocked ?? 0),
      sanitized: Number(totalRow?.sanitized ?? 0),
      quarantined_open: Number(qOpen?.cnt ?? 0),
      rate_limited: Number(totalRow?.rl ?? 0),
    },
    by_category: byCat.map((r) => ({ threat_category: r.threat_category, count: Number(r.count) })),
    recent_events: recent,
    quarantine_items: qItems,
  };
}

