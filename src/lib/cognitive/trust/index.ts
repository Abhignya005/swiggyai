import crypto from "node:crypto";
import type { EvidenceRecord } from "../core/types";

export function buildCandidateEvidence(candidate: {
  dish_id: string;
  restaurant_id: string;
  price_inr: number;
  eta_mins: number;
  diet_tag: string;
  nutrition_status?: string;
  has_incomplete_ingredients?: boolean;
}): EvidenceRecord[] {
  const now = new Date().toISOString();
  const records: EvidenceRecord[] = [
    {
      id: `ev_${crypto.randomUUID().slice(0, 8)}`,
      source_id: candidate.dish_id,
      source_type: "VERIFIED_DB",
      claim: `Price verified from current menu: ₹${candidate.price_inr}`,
      verification_status: "VERIFIED",
      related_entity: candidate.dish_id,
      timestamp: now,
    },
    {
      id: `ev_${crypto.randomUUID().slice(0, 8)}`,
      source_id: candidate.restaurant_id,
      source_type: "VERIFIED_DB",
      claim: `Restaurant open & diet tag ${candidate.diet_tag} checked by safety kernel`,
      verification_status: "VERIFIED",
      related_entity: candidate.restaurant_id,
      timestamp: now,
    },
    {
      id: `ev_${crypto.randomUUID().slice(0, 8)}`,
      source_id: "eta_predictor",
      source_type: "SYNTHETIC_DEMO",
      claim: `Estimated delivery time: ${candidate.eta_mins} mins`,
      verification_status: "SYNTHETIC",
      related_entity: candidate.restaurant_id,
      timestamp: now,
      limitation: "ETA model uses deterministic/synthetic baseline until live rider telemetry is connected.",
    },
  ];

  if (candidate.has_incomplete_ingredients) {
    records.push({
      id: `ev_${crypto.randomUUID().slice(0, 8)}`,
      source_id: candidate.dish_id,
      source_type: "UNKNOWN",
      claim: "Ingredient graph coverage is partial for this item.",
      verification_status: "INCOMPLETE",
      related_entity: candidate.dish_id,
      timestamp: now,
      limitation: "Missing ingredient entries are never treated as proof of allergen safety.",
    });
  }

  if (candidate.nutrition_status && candidate.nutrition_status !== "VERIFIED") {
    records.push({
      id: `ev_${crypto.randomUUID().slice(0, 8)}`,
      source_id: candidate.dish_id,
      source_type: candidate.nutrition_status === "UNKNOWN" ? "UNKNOWN" : "MERCHANT_PROVIDED",
      claim: `Nutrition metadata status: ${candidate.nutrition_status}`,
      verification_status: candidate.nutrition_status === "UNKNOWN" ? "UNVERIFIED" : "INCOMPLETE",
      related_entity: candidate.dish_id,
      timestamp: now,
    });
  }

  return records;
}

