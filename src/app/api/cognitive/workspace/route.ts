import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { runGlobalCognitiveWorkspace } from "@/lib/cognitive/workspace";
import { listCognitiveEvents } from "@/lib/cognitive/event-bus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const wsSchema = z.object({
  query: z.string().min(1).max(1200),
  session_id: z.string().max(64).optional(),
  force_deep: z.boolean().optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const events = await listCognitiveEvents(user.id, { limit: 25 });
  return NextResponse.json({ events });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = wsSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const result = await runGlobalCognitiveWorkspace(user, parsed.data.query, parsed.data);
  return NextResponse.json(result);
}
