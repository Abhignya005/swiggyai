import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { optimizeOrderGroup } from "../../commerce/groups";
import type { UserProfile } from "../../types";

export type FairnessObjective =
  | "BALANCE_SATISFACTION_AND_COST"
  | "MINIMIZE_TOTAL_COST"
  | "MINIMIZE_COST_INEQUALITY";

export interface NegotiationProposal {
  id: string;
  label: string;
  restaurant_name: string;
  total_inr: number;
  max_member_share_inr: number;
  min_member_share_inr: number;
  inequality_spread_inr: number;
  fairness_note: string;
  votes: string[]; // user_ids who voted
}

export interface NegotiationSession {
  id: string;
  group_id: string;
  objective: FairnessObjective;
  proposals: NegotiationProposal[];
  fairness_metrics: {
    privacy_preserved: boolean;
    participant_count: number;
    approval_required: boolean;
  };
  approved_proposal_id: string | null;
  status: string;
  updated_at: string;
}

/**
 * GenieDebate: Privacy-preserving social group negotiation.
 * Never exposes individual participant dietary or allergen restrictions.
 */
export async function generateGroupNegotiation(
  requester: UserProfile,
  groupId: string,
  objective: FairnessObjective = "BALANCE_SATISFACTION_AND_COST"
): Promise<NegotiationSession> {
  const db = await ensureDatabaseReady();
  const groupOpt = await optimizeOrderGroup(requester, groupId);
  const now = new Date().toISOString();

  const proposals: NegotiationProposal[] = [];
  if (groupOpt.feasible && groupOpt.allocations.length > 0) {
    const shares = groupOpt.allocations.map((a) => a.total_share_paise / 100);
    const maxShare = Math.max(...shares);
    const minShare = Math.min(...shares);
    proposals.push({
      id: `prop_${crypto.randomUUID().slice(0, 8)}`,
      label: `Primary Consensus (${objective.replace(/_/g, " ").toLowerCase()})`,
      restaurant_name: groupOpt.restaurant_name || "Selected Restaurant",
      total_inr: Number(((groupOpt.total_paise ?? 0) / 100).toFixed(2)),
      max_member_share_inr: Number(maxShare.toFixed(2)),
      min_member_share_inr: Number(minShare.toFixed(2)),
      inequality_spread_inr: Number((maxShare - minShare).toFixed(2)),
      fairness_note:
        "This combination satisfies all mandatory group restrictions and fits each participant's budget without disclosing private restrictions.",
      votes: [],
    });
  }

  const session: NegotiationSession = {
    id: `neg_${groupId}`,
    group_id: groupId,
    objective,
    proposals,
    fairness_metrics: {
      privacy_preserved: true,
      participant_count: groupOpt.allocations.length,
      approval_required: true,
    },
    approved_proposal_id: null,
    status: proposals.length > 0 ? "VOTING_OPEN" : "NO_FEASIBLE_PROPOSAL",
    updated_at: now,
  };

  await db.run(
    `INSERT INTO negotiation_sessions (
      id, group_id, objective, proposals_json, votes_json,
      fairness_metrics_json, approved_proposal_id, status, updated_at
    ) VALUES (?, ?, ?, ?, '[]', ?, NULL, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      objective = ?, proposals_json = ?, fairness_metrics_json = ?,
      approved_proposal_id = NULL, status = ?, updated_at = ?`,
    [
      session.id,
      groupId,
      objective,
      JSON.stringify(proposals),
      JSON.stringify(session.fairness_metrics),
      session.status,
      now,
      objective,
      JSON.stringify(proposals),
      JSON.stringify(session.fairness_metrics),
      session.status,
      now,
    ]
  );

  return session;
}

export async function voteOnGroupProposal(
  groupId: string,
  proposalId: string,
  userId: string
): Promise<{ ok: boolean; session?: NegotiationSession; error?: string }> {
  const db = await ensureDatabaseReady();
  const member = await db.get<{ id: string }>(
    "SELECT id FROM group_members WHERE group_id = ? AND user_id = ?",
    [groupId, userId]
  );
  if (!member) return { ok: false, error: "NOT_A_GROUP_MEMBER" };

  const row = await db.get<{
    id: string;
    group_id: string;
    objective: FairnessObjective;
    proposals_json: string;
    fairness_metrics_json: string;
    approved_proposal_id: string | null;
    status: string;
    updated_at: string;
  }>("SELECT * FROM negotiation_sessions WHERE group_id = ?", [groupId]);

  if (!row) return { ok: false, error: "NEGOTIATION_NOT_FOUND" };

  const proposals = JSON.parse(row.proposals_json || "[]") as NegotiationProposal[];
  let found = false;
  for (const p of proposals) {
    p.votes = p.votes.filter((v) => v !== userId);
    if (p.id === proposalId) {
      p.votes.push(userId);
      found = true;
    }
  }
  if (!found) return { ok: false, error: "PROPOSAL_NOT_FOUND" };

  const now = new Date().toISOString();
  await db.run(
    "UPDATE negotiation_sessions SET proposals_json = ?, updated_at = ? WHERE id = ?",
    [JSON.stringify(proposals), now, row.id]
  );

  return {
    ok: true,
    session: {
      id: row.id,
      group_id: row.group_id,
      objective: row.objective,
      proposals,
      fairness_metrics: JSON.parse(row.fairness_metrics_json || "{}"),
      approved_proposal_id: row.approved_proposal_id,
      status: row.status,
      updated_at: now,
    },
  };
}
