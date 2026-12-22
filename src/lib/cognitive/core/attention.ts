import { ensureDatabaseReady } from "../../db";
import type { UserProfile } from "../../types";
import type { ConstraintSet } from "./types";

export interface WorkingMemoryState {
  session_id: string;
  user_id: string;
  active_goal: string;
  topic: string;
  active_constraints: {
    max_budget_inr?: number;
    people_count?: number;
    spicy_hint?: boolean;
    quick_hint?: boolean;
    cuisines?: string[];
  };
  excluded_restaurant_ids: string[];
  summary: string;
  turn_count: number;
  expires_at: string;
  updated_at: string;
}

interface SessionRow {
  id: string;
  user_id: string;
  active_goal: string;
  topic: string;
  active_constraints_json: string;
  excluded_restaurant_ids_json: string;
  summary: string;
  turn_count: number;
  expires_at: string;
  updated_at: string;
}

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours bounded working memory

export async function getWorkingMemory(
  userId: string,
  sessionId = "default"
): Promise<WorkingMemoryState> {
  const db = await ensureDatabaseReady();
  const id = `${userId}:${sessionId}`;
  const row = await db.get<SessionRow>(
    "SELECT * FROM cognitive_sessions WHERE id = ? AND user_id = ?",
    [id, userId]
  );

  const now = new Date();
  if (row && new Date(row.expires_at).getTime() > now.getTime()) {
    return {
      session_id: sessionId,
      user_id: userId,
      active_goal: row.active_goal,
      topic: row.topic,
      active_constraints: JSON.parse(row.active_constraints_json || "{}"),
      excluded_restaurant_ids: JSON.parse(row.excluded_restaurant_ids_json || "[]"),
      summary: row.summary,
      turn_count: Number(row.turn_count ?? 0),
      expires_at: row.expires_at,
      updated_at: row.updated_at,
    };
  }

  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const nowIso = now.toISOString();
  await db.run(
    `INSERT INTO cognitive_sessions (
      id, user_id, active_goal, topic, active_constraints_json,
      excluded_restaurant_ids_json, summary, turn_count, expires_at, updated_at
    ) VALUES (?, ?, '', '', '{}', '[]', '', 0, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      active_goal = '', topic = '', active_constraints_json = '{}',
      excluded_restaurant_ids_json = '[]', summary = '', turn_count = 0,
      expires_at = ?, updated_at = ?`,
    [id, userId, expiresAt, nowIso, expiresAt, nowIso]
  );

  return {
    session_id: sessionId,
    user_id: userId,
    active_goal: "",
    topic: "",
    active_constraints: {},
    excluded_restaurant_ids: [],
    summary: "",
    turn_count: 0,
    expires_at: expiresAt,
    updated_at: nowIso,
  };
}

export async function resetWorkingMemory(
  userId: string,
  sessionId = "default"
): Promise<WorkingMemoryState> {
  const db = await ensureDatabaseReady();
  const id = `${userId}:${sessionId}`;
  await db.run("DELETE FROM cognitive_sessions WHERE id = ? AND user_id = ?", [
    id,
    userId,
  ]);
  return getWorkingMemory(userId, sessionId);
}

/**
 * Attention-guided multi-turn constraint extraction & retention.
 * Combines current message cues with active working memory without overwriting
 * hard user diet/allergen rules.
 */
export async function updateWorkingMemoryFromTurn(
  user: UserProfile,
  query: string,
  sessionId = "default",
  recentOrderedRestaurantId?: string | null
): Promise<{ working: WorkingMemoryState; constraints: ConstraintSet }> {
  const db = await ensureDatabaseReady();
  const current = await getWorkingMemory(user.id, sessionId);
  const lower = query.toLowerCase();

  const nextConstraints = { ...current.active_constraints };
  const excluded = new Set(current.excluded_restaurant_ids);

  // Extract budget constraint ("under ₹250", "within 400", "₹300")
  const budgetMatch = query.match(/(?:₹|rs\.?|inr|under|below|budget|within)\s*(\d{2,5})/i);
  if (budgetMatch) {
    nextConstraints.max_budget_inr = Math.max(50, Number(budgetMatch[1]));
  }

  // Extract participant count ("for two", "for 3 people", "5 friends")
  const peopleMatch = lower.match(/(?:for|with)\s*(\d+|two|three|four|five|six)\s*(?:people|friends|persons|pax)?/i);
  if (peopleMatch) {
    const wordMap: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };
    const rawP = peopleMatch[1];
    nextConstraints.people_count = wordMap[rawP] ?? (Number(rawP) || 1);
  }

  if (/\b(spicy|teekha|fiery|mirchi|hot)\b/i.test(lower)) nextConstraints.spicy_hint = true;
  if (/\b(quick|fast|simple|hurry|busy|instant)\b/i.test(lower)) nextConstraints.quick_hint = true;

  // Exclude yesterday's / last restaurant if requested
  if (
    /(not|avoid|skip|except).*(yesterday|last|previous)\s*(restaurant|place|meal|order)/i.test(lower) &&
    recentOrderedRestaurantId
  ) {
    excluded.add(recentOrderedRestaurantId);
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const nowIso = now.toISOString();
  const nextTurn = current.turn_count + 1;
  const summary = `Turn ${nextTurn}: "${query.slice(0, 120)}"`;

  const id = `${user.id}:${sessionId}`;
  await db.run(
    `UPDATE cognitive_sessions SET
      active_goal = ?, topic = ?, active_constraints_json = ?,
      excluded_restaurant_ids_json = ?, summary = ?, turn_count = ?,
      expires_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      query.slice(0, 140),
      nextConstraints.spicy_hint ? "spicy_discovery" : "food_discovery",
      JSON.stringify(nextConstraints),
      JSON.stringify(Array.from(excluded)),
      summary,
      nextTurn,
      expiresAt,
      nowIso,
      id,
      user.id,
    ]
  );

  const working: WorkingMemoryState = {
    session_id: sessionId,
    user_id: user.id,
    active_goal: query.slice(0, 140),
    topic: nextConstraints.spicy_hint ? "spicy_discovery" : "food_discovery",
    active_constraints: nextConstraints,
    excluded_restaurant_ids: Array.from(excluded),
    summary,
    turn_count: nextTurn,
    expires_at: expiresAt,
    updated_at: nowIso,
  };

  const constraints: ConstraintSet = {
    diet_preference: user.diet_preference,
    allergens: user.allergens,
    strict_allergy_mode: Boolean(user.strict_allergy_mode),
    max_budget_inr: nextConstraints.max_budget_inr,
    min_people: nextConstraints.people_count,
    city: user.default_city,
    excluded_restaurant_ids: working.excluded_restaurant_ids,
    required_cuisines: nextConstraints.cuisines,
    spicy_hint: nextConstraints.spicy_hint,
    quick_hint: nextConstraints.quick_hint,
  };

  return { working, constraints };
}

