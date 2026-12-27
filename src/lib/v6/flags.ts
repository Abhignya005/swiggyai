export const V6_FLAGS = {
  ENABLE_MEAL_COMPILER: process.env.V6_ENABLE_MEAL_COMPILER !== "false",
  ENABLE_REVERSE_MARKETPLACE: process.env.V6_ENABLE_REVERSE_MARKETPLACE !== "false",
  ENABLE_NEGOTIATOR: process.env.V6_ENABLE_NEGOTIATOR !== "false",
  ENABLE_TRUE_COST: process.env.V6_ENABLE_TRUE_COST !== "false",
  ENABLE_DECISION_RECEIPT: process.env.V6_ENABLE_DECISION_RECEIPT !== "false",
  ENABLE_FOOD_DNA: process.env.V6_ENABLE_FOOD_DNA !== "false",
  ENABLE_QUALITY_SCORE: process.env.V6_ENABLE_QUALITY_SCORE !== "false",
  ENABLE_DISPUTES: process.env.V6_ENABLE_DISPUTES !== "false",
} as const;

export type V6FlagKey = keyof typeof V6_FLAGS;

export function isV6Enabled(flag: V6FlagKey): boolean {
  return Boolean(V6_FLAGS[flag]);
}

