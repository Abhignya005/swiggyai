import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  deleteCognitiveMemory,
  searchCognitiveMemories,
  storeCognitiveMemory,
} from "@/lib/cognitive/memory";
import type { MemoryType } from "@/lib/cognitive/core/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  memory_type: z.enum(["SEMANTIC", "EPISODIC", "PROCEDURAL", "WORKING", "NEGATIVE", "PROSPECTIVE"]),
  title: z.string().min(1).max(140),
  content: z.string().min(1).max(600),
  related_entity_ids: z.array(z.string()).max(10).optional(),
  expires_at: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const query = url.searchParams.get("q") || undefined;
  const memoryType = (url.searchParams.get("type") as MemoryType | null) || undefined;
  const memories = await searchCognitiveMemories(user.id, {
    query,
    memory_type: memoryType,
    limit: 30,
  });
  return NextResponse.json({ memories });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const result = await storeCognitiveMemory({
    user_id: user.id,
    ...parsed.data,
    source: "user",
  });
  if (!result.stored) {
    return NextResponse.json(
      { error: result.blocked_reason || "MEMORY_BLOCKED" },
      { status: result.blocked_reason === "MEMORY_POISONING_BLOCKED" ? 403 : 400 }
    );
  }
  return NextResponse.json({ memory: result.memory }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || undefined;
  const res = await deleteCognitiveMemory(user.id, id);
  return NextResponse.json(res);
}

