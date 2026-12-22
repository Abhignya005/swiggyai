import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import {
  clearAllUserPreferences,
  deleteUserPreference,
  listUserPreferences,
  upsertUserPreference,
} from "@/lib/commerce/preferences";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const upsertSchema = z.object({
  pref_type: z.enum(["CUISINE", "RESTAURANT", "SPICE", "DISLIKE", "BUDGET", "MEAL_TIME", "SETTING"]),
  pref_key: z.string().min(1).max(64),
  pref_value: z.string().min(1).max(120),
  source: z.enum(["EXPLICIT", "INFERRED"]).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json(await listUserPreferences(user));
}

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = upsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const saved = await upsertUserPreference(user, parsed.data);
  return NextResponse.json({ preference: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    const ok = await deleteUserPreference(user, id);
    return NextResponse.json({ deleted: ok });
  }
  await clearAllUserPreferences(user);
  return NextResponse.json({ cleared: true });
}

