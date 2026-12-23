import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { ensureCuratedRecipes } from "../../cognitive/pantry";

export interface StructuredCookingStep {
  step_number: number;
  instruction: string;
  timer_seconds: number | null;
  safety_note?: string;
}

/**
 * GenieCook: Interactive guided cooking copilot with timers & step persistence.
 * Never claims food is safely cooked from visual appearance alone.
 */
export async function startOrGetCookingSession(
  userId: string,
  recipeId: string,
  servings = 2
): Promise<{
  session_id: string;
  recipe_name: string;
  servings: number;
  current_step: number;
  steps: StructuredCookingStep[];
  status: string;
} | null> {
  await ensureCuratedRecipes();
  const db = await ensureDatabaseReady();
  const rec = await db.get<{
    id: string;
    name: string;
    instructions_json: string;
    prep_mins: number;
  }>("SELECT id, name, instructions_json, prep_mins FROM recipes WHERE id = ?", [recipeId]);
  if (!rec) return null;

  const rawSteps = JSON.parse(rec.instructions_json || "[]") as string[];
  const perStepSec = Math.max(60, Math.round((rec.prep_mins * 60) / Math.max(1, rawSteps.length)));
  const steps: StructuredCookingStep[] = rawSteps.map((instr, i) => ({
    step_number: i + 1,
    instruction: instr,
    timer_seconds: perStepSec,
    safety_note: /cook|sear|simmer|boil|pressure/i.test(instr)
      ? "Follow safe internal heat & hygiene guidelines before serving."
      : undefined,
  }));

  const existing = await db.get<{
    id: string; servings: number; current_step: number; status: string;
  }>("SELECT id, servings, current_step, status FROM cooking_sessions WHERE user_id = ? AND recipe_id = ? AND status = 'IN_PROGRESS'", [userId, recipeId]);

  if (existing) {
    return {
      session_id: existing.id,
      recipe_name: rec.name,
      servings: existing.servings,
      current_step: existing.current_step,
      steps,
      status: existing.status,
    };
  }

  const id = `cook_${crypto.randomUUID().slice(0, 10)}`;
  await db.run(
    `INSERT INTO cooking_sessions (
      id, user_id, recipe_id, recipe_name, servings, current_step, total_steps, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?, 'IN_PROGRESS', ?)`,
    [id, userId, rec.id, rec.name, servings, steps.length, new Date().toISOString()]
  );

  return {
    session_id: id,
    recipe_name: rec.name,
    servings,
    current_step: 0,
    steps,
    status: "IN_PROGRESS",
  };
}

export async function advanceCookingStep(
  userId: string,
  sessionId: string,
  direction: "NEXT" | "PREV"
): Promise<{ current_step: number; status: string } | null> {
  const db = await ensureDatabaseReady();
  const s = await db.get<{ current_step: number; total_steps: number }>(
    "SELECT current_step, total_steps FROM cooking_sessions WHERE id = ? AND user_id = ?",
    [sessionId, userId]
  );
  if (!s) return null;

  const next = direction === "NEXT"
    ? Math.min(s.total_steps - 1, s.current_step + 1)
    : Math.max(0, s.current_step - 1);
  const status = next >= s.total_steps - 1 ? "COMPLETED" : "IN_PROGRESS";
  await db.run(
    "UPDATE cooking_sessions SET current_step = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    [next, status, new Date().toISOString(), sessionId, userId]
  );
  return { current_step: next, status };
}
