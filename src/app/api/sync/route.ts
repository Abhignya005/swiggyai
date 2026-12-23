import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { applyOfflineSyncBatch } from "@/lib/edge/offline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    ops: z.array(z.object({
      op_key: z.string().min(1).max(120),
      entity_type: z.enum(["PANTRY_UPSERT", "CHECKOUT", "ORDER_PLACE"]),
      payload: z.record(z.unknown()),
    })).max(25),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const res = await applyOfflineSyncBatch(user.id, parsed.data.ops);
  return NextResponse.json(res);
}
