import crypto from "node:crypto";

export type DisputeStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "INFORMATION_REQUIRED"
  | "RESOLUTION_PROPOSED"
  | "ACCEPTED"
  | "REJECTED"
  | "CLOSED";

export type DisputeCategory =
  | "MISSING_ITEM"
  | "WRONG_ITEM"
  | "DAMAGED_PACKAGING"
  | "DELAYED_ORDER"
  | "CHARGE_ISSUE"
  | "QUALITY_ISSUE";

export interface OrderDisputeRecord {
  dispute_id: string;
  order_id: string;
  user_id: string;
  category: DisputeCategory;
  description: string;
  status: DisputeStatus;
  proposed_resolution: string;
  simulated: true;
  created_at: string;
  updated_at: string;
}

const disputesStore = new Map<string, OrderDisputeRecord>();

const RESOLUTION_GUIDANCE: Record<DisputeCategory, string> = {
  MISSING_ITEM: "Eligible for support review for missing-item refund or replacement credit (simulated — no real refund issued).",
  WRONG_ITEM: "Documented for wrong-item support review and merchant verification (simulated).",
  DAMAGED_PACKAGING: "Logged for packaging review; attach photo evidence when available (simulated).",
  DELAYED_ORDER: "Checked against order ETA & weather buffer for courtesy review (simulated).",
  CHARGE_ISSUE: "Flagged for invoice & tax reconciliation against server-authoritative order snapshot (simulated).",
  QUALITY_ISSUE: "Logged for merchant quality feedback and support review (simulated).",
};

export function createOrderDispute(input: {
  order_id: string;
  user_id: string;
  category: DisputeCategory;
  description: string;
}): OrderDisputeRecord {
  const now = new Date().toISOString();
  const rec: OrderDisputeRecord = {
    dispute_id: `dsp_${crypto.randomUUID().slice(0, 10)}`,
    order_id: input.order_id,
    user_id: input.user_id,
    category: input.category,
    description: input.description.trim().slice(0, 500),
    status: "SUBMITTED",
    proposed_resolution: RESOLUTION_GUIDANCE[input.category],
    simulated: true,
    created_at: now,
    updated_at: now,
  };
  disputesStore.set(rec.dispute_id, rec);
  return rec;
}

export function listDisputesForOrder(orderId: string, userId: string): OrderDisputeRecord[] {
  return Array.from(disputesStore.values())
    .filter((d) => d.order_id === orderId && d.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

