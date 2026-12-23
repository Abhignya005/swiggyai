import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";
import { publishCognitiveEvent } from "../event-bus";

export type GoalType = "IMMEDIATE" | "SCHEDULED" | "EVENT" | "STUDENT_BUDGET" | "HOUSEHOLD" | "COOKING";
export type GoalStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "EXPIRED";

export interface ExtractedGoal {
  title: string;
  goal_type: GoalType;
  priority: number;
  constraints: {
    budget_inr?: number;
    participants?: number;
    diet_mention?: string;
    schedule_hint?: string;
  };
  missing_info: string[];
  clarification_needed: boolean;
  clarification_question: string | null;
  requires_confirmation: boolean;
}

export interface PersistentGoal {
  id: string;
  user_id: string;
  title: string;
  goal_type: GoalType;
  priority: number;
  constraints: Record<string, unknown>;
  missing_info: string[];
  success_criteria: string;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
}

/**
 * GenieIntent: Deep goal understanding beyond flat keyword intent classification.
 * Distinguishes scheduling cues (e.g. "I have an interview tomorrow morning")
 * from explicit purchase intent — never assumes a user wants to buy food.
 */
export function extractDeepGoal(query: string): ExtractedGoal {
  const lower = query.toLowerCase();
  const budgetMatch = query.match(/(?:₹|rs\.?|inr|under|within|budget)\s*(\d{2,5})/i);
  const peopleMatch = lower.match(/(\d+|two|three|four|five|ten)\s*(?:friends|people|guests|persons)/i);
  const wordNum: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, ten: 10 };
  const participants = peopleMatch ? wordNum[peopleMatch[1]] ?? Number(peopleMatch[1]) : undefined;
  const budgetInr = budgetMatch ? Number(budgetMatch[1]) : undefined;
  const dietMention = /\bjain\b/i.test(lower)
    ? "JAIN"
    : /\bvegan\b/i.test(lower)
      ? "VEGAN"
      : /\bveg|vegetarian\b/i.test(lower)
        ? "VEG"
        : undefined;

  const missing: string[] = [];
  if (/interview|exam|meeting tomorrow|early morning/i.test(lower) && !/order|buy|add/i.test(lower)) {
    return {
      title: query.slice(0, 120),
      goal_type: "SCHEDULED",
      priority: 60,
      constraints: {
        budget_inr: budgetInr,
        schedule_hint: "upcoming_schedule",
      },
      missing_info: ["meal_preference", "timing"],
      clarification_needed: true,
      clarification_question:
        "Would you like a light, quick breakfast or lunch plan prepared for tomorrow?",
      requires_confirmation: false,
    };
  }

  if (/birthday|party|hackathon|event|celebration|gathering/i.test(lower) || (participants && participants >= 6)) {
    if (!budgetInr) missing.push("total_budget");
    if (!participants) missing.push("guest_count");
    return {
      title: query.slice(0, 120),
      goal_type: "EVENT",
      priority: 85,
      constraints: { budget_inr: budgetInr, participants, diet_mention: dietMention },
      missing_info: missing,
      clarification_needed: missing.length > 0,
      clarification_question:
        missing.length > 0 ? `To plan this event well, could you share the ${missing.join(" and ").replace(/_/g, " ")}?` : null,
      requires_confirmation: true,
    };
  }

  if (/days?\s*left|next\s*\d+\s*days|hostel|student|monthly\s*budget/i.test(lower)) {
    return {
      title: query.slice(0, 120),
      goal_type: "STUDENT_BUDGET",
      priority: 75,
      constraints: { budget_inr: budgetInr, diet_mention: dietMention },
      missing_info: budgetInr ? [] : ["remaining_budget"],
      clarification_needed: !budgetInr,
      clarification_question: budgetInr ? null : "How much budget do you have left to plan around?",
      requires_confirmation: false,
    };
  }

  if (/cook|recipe|pantry|ingredients i have|make at home/i.test(lower)) {
    return {
      title: query.slice(0, 120),
      goal_type: "COOKING",
      priority: 70,
      constraints: { diet_mention: dietMention, participants },
      missing_info: [],
      clarification_needed: false,
      clarification_question: null,
      requires_confirmation: false,
    };
  }

  return {
    title: query.slice(0, 120),
    goal_type: "IMMEDIATE",
    priority: 50,
    constraints: { budget_inr: budgetInr, participants, diet_mention: dietMention },
    missing_info: missing,
    clarification_needed: false,
    clarification_question: null,
    requires_confirmation: /place order|confirm order|checkout/i.test(lower),
  };
}

export async function createPersistentGoal(
  userId: string,
  extracted: ExtractedGoal,
  correlationId?: string
): Promise<PersistentGoal> {
  const db = await ensureDatabaseReady();
  const id = `goal_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();

  await db.run(
    `INSERT INTO cognitive_goals (
      id, user_id, title, goal_type, priority, constraints_json,
      preferences_json, missing_info_json, success_criteria, status, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '{}', ?, ?, 'ACTIVE', ?, ?, ?)`,
    [
      id,
      userId,
      extracted.title,
      extracted.goal_type,
      extracted.priority,
      JSON.stringify(extracted.constraints),
      JSON.stringify(extracted.missing_info),
      `Satisfy ${extracted.goal_type} request within user diet & allergen rules.`,
      expiresAt,
      now,
      now,
    ]
  );

  await publishCognitiveEvent({
    user_id: userId,
    correlation_id: correlationId || id,
    event_type: "GOAL_CREATED",
    payload: { goal_id: id, goal_type: extracted.goal_type, title: extracted.title },
  });

  return {
    id,
    user_id: userId,
    title: extracted.title,
    goal_type: extracted.goal_type,
    priority: extracted.priority,
    constraints: extracted.constraints,
    missing_info: extracted.missing_info,
    success_criteria: `Satisfy ${extracted.goal_type} request within user diet & allergen rules.`,
    status: "ACTIVE",
    created_at: now,
    updated_at: now,
  };
}

export async function listUserGoals(userId: string, status?: GoalStatus): Promise<PersistentGoal[]> {
  const db = await ensureDatabaseReady();
  const rows = status
    ? await db.all<{
        id: string; user_id: string; title: string; goal_type: GoalType; priority: number;
        constraints_json: string; missing_info_json: string; success_criteria: string;
        status: GoalStatus; created_at: string; updated_at: string;
      }>("SELECT * FROM cognitive_goals WHERE user_id = ? AND status = ? ORDER BY updated_at DESC LIMIT 20", [userId, status])
    : await db.all<{
        id: string; user_id: string; title: string; goal_type: GoalType; priority: number;
        constraints_json: string; missing_info_json: string; success_criteria: string;
        status: GoalStatus; created_at: string; updated_at: string;
      }>("SELECT * FROM cognitive_goals WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20", [userId]);

  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    title: r.title,
    goal_type: r.goal_type,
    priority: Number(r.priority),
    constraints: JSON.parse(r.constraints_json || "{}"),
    missing_info: JSON.parse(r.missing_info_json || "[]"),
    success_criteria: r.success_criteria,
    status: r.status,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export async function updateGoalStatus(
  userId: string,
  goalId: string,
  status: GoalStatus
): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    "UPDATE cognitive_goals SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    [status, new Date().toISOString(), goalId, userId]
  );
  if (res.changes > 0) {
    await publishCognitiveEvent({
      user_id: userId,
      correlation_id: goalId,
      event_type: "GOAL_UPDATED",
      payload: { goal_id: goalId, status },
    });
  }
  return res.changes > 0;
}
