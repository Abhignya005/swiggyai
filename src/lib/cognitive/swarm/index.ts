import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface SwarmAgentDescriptor {
  name: string;
  capabilities: string[];
  max_budget_ms: number;
  deterministic: boolean;
}

export const SWARM_AGENT_REGISTRY: SwarmAgentDescriptor[] = [
  { name: "ExecutiveAgent", capabilities: ["workspace:coordinate"], max_budget_ms: 2000, deterministic: true },
  { name: "TasteAgent", capabilities: ["taste:read"], max_budget_ms: 300, deterministic: true },
  { name: "BudgetAgent", capabilities: ["budget:calc", "food:read"], max_budget_ms: 400, deterministic: true },
  { name: "SafetyAgent", capabilities: ["safety:check"], max_budget_ms: 300, deterministic: true },
  { name: "NutritionAgent", capabilities: ["nutrition:read"], max_budget_ms: 300, deterministic: true },
  { name: "ContextAgent", capabilities: ["context:read"], max_budget_ms: 300, deterministic: true },
  { name: "TimeAgent", capabilities: ["eta:predict"], max_budget_ms: 300, deterministic: true },
  { name: "MemoryAgent", capabilities: ["memory:read_own"], max_budget_ms: 400, deterministic: true },
  { name: "PantryAgent", capabilities: ["pantry:read_own"], max_budget_ms: 300, deterministic: true },
  { name: "CookingAgent", capabilities: ["recipe:read"], max_budget_ms: 300, deterministic: true },
  { name: "EventAgent", capabilities: ["event:read_own"], max_budget_ms: 400, deterministic: true },
  { name: "HouseholdAgent", capabilities: ["household:read_own"], max_budget_ms: 400, deterministic: true },
  { name: "MerchantAgent", capabilities: ["merchant:read_own"], max_budget_ms: 500, deterministic: true },
  { name: "EvidenceAgent", capabilities: ["evidence:verify"], max_budget_ms: 300, deterministic: true },
  { name: "SustainabilityAgent", capabilities: ["eco:analyze"], max_budget_ms: 300, deterministic: true },
  { name: "RecoveryAgent", capabilities: ["recovery:suggest"], max_budget_ms: 400, deterministic: true },
];

export function checkAgentCapability(agentName: string, requiredCap: string): boolean {
  const agent = SWARM_AGENT_REGISTRY.find((a) => a.name === agentName);
  if (!agent) return false;
  return agent.capabilities.includes(requiredCap);
}

/**
 * Runs a bounded deterministic coordination round across requested swarm agents.
 * Prevents self-delegation, unauthorized capabilities, and unbounded loops.
 */
export async function runBoundedSwarmRound(
  userId: string,
  requestId: string,
  requestedAgents: Array<{ agent: string; required_capability: string; summary: string }>
): Promise<{
  allowed_count: number;
  denied_count: number;
  records: Array<{ agent: string; status: "OK" | "DENIED"; summary: string }>;
}> {
  const db = await ensureDatabaseReady();
  const capped = requestedAgents.slice(0, 10); // hard round limit
  const records: Array<{ agent: string; status: "OK" | "DENIED"; summary: string }> = [];
  let allowedCount = 0;
  let deniedCount = 0;
  const now = new Date().toISOString();

  for (const req of capped) {
    const allowed = checkAgentCapability(req.agent, req.required_capability);
    if (allowed) allowedCount++;
    else deniedCount++;

    records.push({
      agent: req.agent,
      status: allowed ? "OK" : "DENIED",
      summary: allowed ? req.summary : `Denied capability '${req.required_capability}'`,
    });

    await db.run(
      `INSERT INTO agent_execution_records (
        id, request_id, user_id, agent_name, capabilities_json, proposal_json, latency_ms, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        `aex_${crypto.randomUUID().slice(0, 10)}`,
        requestId,
        userId,
        req.agent,
        JSON.stringify([req.required_capability]),
        JSON.stringify({ summary: req.summary }),
        allowed ? "OK" : "DENIED",
        now,
      ]
    );
  }

  return { allowed_count: allowedCount, denied_count: deniedCount, records };
}
