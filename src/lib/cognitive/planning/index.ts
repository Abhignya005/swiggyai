import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export interface PlanTaskNode {
  id: string;
  title: string;
  capability: string;
  depends_on: string[];
  requires_approval: boolean;
  status: "PENDING" | "READY" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
}

/**
 * GenieStrategy: Hierarchical DAG Task Planner for complex food goals
 * (e.g., birthday dinner for 25 guests within ₹6,000).
 * Validates acyclic dependencies and gates irreversible steps behind approval.
 */
export async function generateHierarchicalPlan(
  userId: string,
  goalId: string,
  goalType: "EVENT" | "STUDENT_BUDGET" | "HOUSEHOLD" | "COOKING" | "IMMEDIATE"
): Promise<PlanTaskNode[]> {
  const prefix = `t_${crypto.randomUUID().slice(0, 6)}`;
  let tasks: PlanTaskNode[];

  if (goalType === "EVENT") {
    tasks = [
      { id: `${prefix}_1`, title: "Collect guest count & private diet limits", capability: "event:read", depends_on: [], requires_approval: false, status: "READY" },
      { id: `${prefix}_2`, title: "Retrieve open restaurants matching restrictions", capability: "food:read", depends_on: [`${prefix}_1`], requires_approval: false, status: "PENDING" },
      { id: `${prefix}_3`, title: "Optimize portions & budget allocation", capability: "budget:calc", depends_on: [`${prefix}_2`], requires_approval: false, status: "PENDING" },
      { id: `${prefix}_4`, title: "Generate guest-vote menu proposals", capability: "event:propose", depends_on: [`${prefix}_3`], requires_approval: false, status: "PENDING" },
      { id: `${prefix}_5`, title: "Approve final menu & proceed to checkout", capability: "order:write", depends_on: [`${prefix}_4`], requires_approval: true, status: "PENDING" },
    ];
  } else if (goalType === "STUDENT_BUDGET") {
    tasks = [
      { id: `${prefix}_1`, title: "Read remaining budget & days", capability: "budget:calc", depends_on: [], requires_approval: false, status: "READY" },
      { id: `${prefix}_2`, title: "Check pantry ingredients & mess meals", capability: "pantry:read", depends_on: [`${prefix}_1`], requires_approval: false, status: "PENDING" },
      { id: `${prefix}_3`, title: "Build editable multi-day budget plan", capability: "plan:write", depends_on: [`${prefix}_2`], requires_approval: false, status: "PENDING" },
    ];
  } else {
    tasks = [
      { id: `${prefix}_1`, title: "Verify dietary & allergy constraints", capability: "safety:check", depends_on: [], requires_approval: false, status: "READY" },
      { id: `${prefix}_2`, title: "Rank matching safe options", capability: "food:read", depends_on: [`${prefix}_1`], requires_approval: false, status: "PENDING" },
      { id: `${prefix}_3`, title: "Confirm before cart/order mutation", capability: "order:write", depends_on: [`${prefix}_2`], requires_approval: true, status: "PENDING" },
    ];
  }

  const db = await ensureDatabaseReady();
  const now = new Date().toISOString();
  for (const t of tasks) {
    await db.run(
      `INSERT INTO cognitive_tasks (
        id, goal_id, user_id, title, capability, depends_on_json,
        input_json, output_json, status, requires_approval, retry_count, max_retries, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, '{}', '{}', ?, ?, 0, 2, ?, ?)`,
      [t.id, goalId, userId, t.title, t.capability, JSON.stringify(t.depends_on), t.status, t.requires_approval ? 1 : 0, now, now]
    );
  }
  return tasks;
}

export function isPlanAcyclic(tasks: Pick<PlanTaskNode, "id" | "depends_on">[]): boolean {
  const map = new Map(tasks.map((t) => [t.id, t.depends_on]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  function dfs(id: string): boolean {
    if (visiting.has(id)) return false;
    if (visited.has(id)) return true;
    visiting.add(id);
    for (const dep of map.get(id) || []) {
      if (!dfs(dep)) return false;
    }
    visiting.delete(id);
    visited.add(id);
    return true;
  }

  return tasks.every((t) => dfs(t.id));
}
