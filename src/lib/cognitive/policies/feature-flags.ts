/**
 * Centralized server-side feature flags for Twiggy Genie 3.0.
 * Defaults are safe and deterministic; experimental capabilities can be toggled via env.
 */
export interface CognitiveFeatureFlags {
  ENABLE_COGNITIVE_CORE: boolean;
  ENABLE_TASTE_TWIN: boolean;
  ENABLE_EPISODIC_MEMORY: boolean;
  ENABLE_CONTEXT_ENGINE: boolean;
  ENABLE_MOOD_AWARENESS: boolean;
  ENABLE_GENIE_VISION: boolean;
  ENABLE_COUNTERFACTUAL_SIMULATION: boolean;
  ENABLE_GENIE_COUNCIL: boolean;
  ENABLE_GENIE_REFLECTION: boolean;
  ENABLE_ROUTINE_PREDICTION: boolean;
  ENABLE_ADAPTIVE_LEARNING: boolean;
  ENABLE_CONTEXTUAL_BANDIT: boolean;
  ENABLE_PANTRY: boolean;
  ENABLE_WEEKLY_PLANNING: boolean;
  ENABLE_GROUP_NEGOTIATION: boolean;
  ENABLE_CURIOSITY_ENGINE: boolean;
  ENABLE_SUSTAINABILITY: boolean;
  ENABLE_MERCHANT_INTELLIGENCE: boolean;
  ENABLE_NEURAL_EMBEDDINGS: boolean;
}

function flag(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return defaultValue;
  return raw.toLowerCase() === "true" || raw === "1";
}

export function getCognitiveFeatureFlags(): CognitiveFeatureFlags {
  return {
    ENABLE_COGNITIVE_CORE: flag("ENABLE_COGNITIVE_CORE", true),
    ENABLE_TASTE_TWIN: flag("ENABLE_TASTE_TWIN", true),
    ENABLE_EPISODIC_MEMORY: flag("ENABLE_EPISODIC_MEMORY", true),
    ENABLE_CONTEXT_ENGINE: flag("ENABLE_CONTEXT_ENGINE", true),
    ENABLE_MOOD_AWARENESS: flag("ENABLE_MOOD_AWARENESS", true),
    ENABLE_GENIE_VISION: flag("ENABLE_GENIE_VISION", true),
    ENABLE_COUNTERFACTUAL_SIMULATION: flag("ENABLE_COUNTERFACTUAL_SIMULATION", true),
    ENABLE_GENIE_COUNCIL: flag("ENABLE_GENIE_COUNCIL", true),
    ENABLE_GENIE_REFLECTION: flag("ENABLE_GENIE_REFLECTION", true),
    ENABLE_ROUTINE_PREDICTION: flag("ENABLE_ROUTINE_PREDICTION", true),
    ENABLE_ADAPTIVE_LEARNING: flag("ENABLE_ADAPTIVE_LEARNING", true),
    ENABLE_CONTEXTUAL_BANDIT: flag("ENABLE_CONTEXTUAL_BANDIT", false), // experimental
    ENABLE_PANTRY: flag("ENABLE_PANTRY", true),
    ENABLE_WEEKLY_PLANNING: flag("ENABLE_WEEKLY_PLANNING", true),
    ENABLE_GROUP_NEGOTIATION: flag("ENABLE_GROUP_NEGOTIATION", true),
    ENABLE_CURIOSITY_ENGINE: flag("ENABLE_CURIOSITY_ENGINE", true),
    ENABLE_SUSTAINABILITY: flag("ENABLE_SUSTAINABILITY", true),
    ENABLE_MERCHANT_INTELLIGENCE: flag("ENABLE_MERCHANT_INTELLIGENCE", true),
    ENABLE_NEURAL_EMBEDDINGS:
      flag("ENABLE_NEURAL_EMBEDDINGS", process.env.RAG_EMBEDDING_PROVIDER === "gemini"),
  };
}

export function isFeatureEnabled(key: keyof CognitiveFeatureFlags): boolean {
  return getCognitiveFeatureFlags()[key];
}

