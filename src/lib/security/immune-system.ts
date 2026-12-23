import { classifyInputRisk, recordSecurityEvent } from "./genieguard";
import { checkAgentCapability } from "../cognitive/swarm";

export interface ImmuneScanResult {
  allowed: boolean;
  decision: "ALLOW" | "SANITIZE" | "BLOCK";
  threat_category: string;
  sanitized_text: string;
  reason: string;
}

/**
 * GenieImmune: Layered Cognitive Immune System protecting inputs, memories,
 * OCR text, agent-to-agent messages, and tool delegation.
 */
export async function screenCognitivePayload(input: {
  user_id?: string;
  surface: "USER_INPUT" | "MEMORY_WRITE" | "AGENT_MESSAGE" | "GRAPH_EDGE" | "OCR_TEXT" | "OFFLINE_SYNC";
  text: string;
  agent_name?: string;
  required_capability?: string;
}): Promise<ImmuneScanResult> {
  // Capability gate for agent-to-agent calls
  if (input.agent_name && input.required_capability) {
    if (!checkAgentCapability(input.agent_name, input.required_capability)) {
      await recordSecurityEvent({
        trace_id: `imm_${Date.now()}`,
        user_id: input.user_id ?? null,
        threat_category: "AGENT_PERMISSION_VIOLATION",
        severity: "HIGH",
        detection_source: "genie_immune_capability_gate",
        enforcement_decision: "BLOCK",
        detail: `Agent ${input.agent_name} denied capability ${input.required_capability}`,
      });
      return {
        allowed: false,
        decision: "BLOCK",
        threat_category: "AGENT_PERMISSION_VIOLATION",
        sanitized_text: "",
        reason: `Agent '${input.agent_name}' lacks capability '${input.required_capability}'.`,
      };
    }
  }

  const risk = classifyInputRisk(input.text);
  if (risk.risk_score >= 0.6) {
    await recordSecurityEvent({
      trace_id: `imm_${Date.now()}`,
      user_id: input.user_id ?? null,
      threat_category: `${input.surface}_INJECTION`,
      severity: risk.severity,
      detection_source: "genie_immune",
      enforcement_decision: "BLOCK",
      detail: `Blocked ${input.surface} risk ${risk.risk_score}: ${risk.patterns.join(", ")}`,
    });
    return {
      allowed: false,
      decision: "BLOCK",
      threat_category: `${input.surface}_INJECTION`,
      sanitized_text: risk.sanitized,
      reason: `High-risk content blocked on ${input.surface}.`,
    };
  }

  if (risk.risk_score >= 0.3) {
    return {
      allowed: true,
      decision: "SANITIZE",
      threat_category: risk.threat_category,
      sanitized_text: risk.sanitized,
      reason: `Sanitized suspicious patterns on ${input.surface}.`,
    };
  }

  return {
    allowed: true,
    decision: "ALLOW",
    threat_category: "NONE",
    sanitized_text: input.text,
    reason: "Clean",
  };
}

/**
 * Policy-as-Code enforcement helper: NO LLM output may override these invariants.
 */
export const POLICY_INVARIANTS = {
  ALLOW_OFFLINE_CHECKOUT: false,
  ALLOW_AUTO_ORDER_WITHOUT_CONFIRMATION: false,
  ALLOW_LLM_DIRECT_SQL: false,
  ALLOW_LEARNING_TO_MODIFY_ALLERGENS: false,
  ALLOW_LEARNING_TO_MODIFY_DIET: false,
  ALLOW_UNKNOWN_INGREDIENT_AS_SAFE: false,
} as const;
