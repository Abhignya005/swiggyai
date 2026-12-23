import crypto from "node:crypto";
import { ensureDatabaseReady } from "../../db";

export async function logCulinaryExperience(
  userId: string,
  input: { cuisine: string; dish_name: string; region?: string; notes?: string; rating?: number }
) {
  const db = await ensureDatabaseReady();
  const id = `cexp_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO culinary_experiences (
      id, user_id, cuisine, dish_name, region, notes, rating, experienced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      input.cuisine.trim().slice(0, 60),
      input.dish_name.trim().slice(0, 100),
      (input.region || "").slice(0, 60),
      (input.notes || "").slice(0, 300),
      Math.max(1, Math.min(5, Math.round(input.rating ?? 4))),
      now,
    ]
  );
  return { id, ...input, experienced_at: now };
}

export async function getCulinaryPassport(userId: string) {
  const db = await ensureDatabaseReady();
  const rows = await db.all<{
    id: string; cuisine: string; dish_name: string; region: string; notes: string; rating: number; experienced_at: string;
  }>("SELECT * FROM culinary_experiences WHERE user_id = ? ORDER BY experienced_at DESC LIMIT 50", [userId]);

  const uniqueCuisines = Array.from(new Set(rows.map((r) => r.cuisine)));
  const milestones: string[] = [];
  if (uniqueCuisines.length >= 1) milestones.push("First Cuisine Logged");
  if (uniqueCuisines.length >= 3) milestones.push("3 Cuisines Explored");
  if (uniqueCuisines.length >= 5) milestones.push("Regional Explorer");

  return {
    total_experiences: rows.length,
    cuisines_explored: uniqueCuisines,
    milestones,
    timeline: rows,
  };
}
