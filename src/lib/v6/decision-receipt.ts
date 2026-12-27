import crypto from "node:crypto";
import type { CompiledMealPlan, CompilationResult } from "./meal-compiler";

export interface DecisionReceipt {
  receipt_id: string;
  content_hash_sha256: string;
  policy_version: string;
  decision_type: "COMPILATION" | "NEGOTIATION" | "CHALLENGE" | "CHECKOUT";
  user_id: string;
  goal: string;
  budget_inr: number;
  final_payable_inr: number | null;
  remaining_budget_inr: number | null;
  selected_restaurant: string | null;
  selected_items: Array<{ name: string; quantity: number; unit_price_inr: number; line_total_inr: number }>;
  candidates_evaluated: number;
  candidates_rejected: number;
  rejection_reasons: Record<string, number>;
  hard_constraints_applied: string[];
  soft_preferences_applied: string[];
  information_quality_avg: number | null;
  uncertainty_note: string;
  verification_status: "VERIFIED_FEASIBLE" | "CONFLICT_DETECTED";
  requires_user_approval: true;
  created_at: string;
}

const receiptsStore = new Map<string, DecisionReceipt>();

function canonicalHash(payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

/**
 * GenieDecisionReceipt — Generates a canonical, SHA-256-hashed, ownership-scoped
 * auditable receipt from actual execution records (zero private model reasoning).
 */
export function createDecisionReceipt(input: {
  user_id: string;
  decision_type: DecisionReceipt["decision_type"];
  compilation: CompilationResult;
  selected_plan: CompiledMealPlan | null;
}): DecisionReceipt {
  const receiptId = `rcpt_${crypto.randomUUID().slice(0, 12)}`;
  const corePayload = {
    receipt_id: receiptId,
    policy_version: "v6-deterministic-1.0",
    decision_type: input.decision_type,
    user_id: input.user_id,
    goal: input.compilation.spec.raw_prompt,
    budget_inr: input.compilation.spec.budget_inr,
    final_payable_inr: input.selected_plan?.true_cost.total_inr ?? null,
    remaining_budget_inr: input.selected_plan?.true_cost.remaining_budget_inr ?? null,
    selected_restaurant: input.selected_plan?.restaurant_name ?? null,
    selected_items:
      input.selected_plan?.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unit_price_inr: i.unit_price_inr,
        line_total_inr: i.line_total_inr,
      })) ?? [],
    candidates_evaluated: input.compilation.candidate_restaurants_checked,
    candidates_rejected: input.compilation.candidates_rejected,
    rejection_reasons: input.compilation.rejection_summary,
    hard_constraints_applied: input.compilation.spec.hard_constraints,
    soft_preferences_applied: input.compilation.spec.soft_preferences,
    information_quality_avg: input.selected_plan?.avg_quality_score ?? null,
    uncertainty_note:
      "Kitchen cross-contamination for severe allergies is not guaranteed absent; prices reflect live catalog snapshots.",
    verification_status: (input.selected_plan ? "VERIFIED_FEASIBLE" : "CONFLICT_DETECTED") as DecisionReceipt["verification_status"],
    requires_user_approval: true as const,
    created_at: new Date().toISOString(),
  };

  const receipt: DecisionReceipt = {
    ...corePayload,
    content_hash_sha256: canonicalHash(corePayload),
  };

  // Keep bounded in-memory index (up to 500 recent receipts per server instance)
  receiptsStore.set(receiptId, receipt);
  if (receiptsStore.size > 500) {
    const oldest = receiptsStore.keys().next().value;
    if (oldest) receiptsStore.delete(oldest);
  }

  return receipt;
}

export function getDecisionReceiptForUser(receiptId: string, userId: string): DecisionReceipt | null {
  const rcpt = receiptsStore.get(receiptId);
  if (!rcpt || rcpt.user_id !== userId) return null;
  return rcpt;
}

export function listDecisionReceiptsForUser(userId: string): DecisionReceipt[] {
  return Array.from(receiptsStore.values())
    .filter((r) => r.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);
}
