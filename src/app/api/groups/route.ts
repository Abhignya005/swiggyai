import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { createOrderGroup, listGroupsForUser } from "@/lib/commerce/groups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  city: z.string().optional(),
  total_budget_inr: z.number().min(100).max(50000),
  display_name: z.string().max(50).optional(),
  individual_budget_inr: z.number().min(50).max(50000).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ groups: await listGroupsForUser(user) });
}

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  const group = await createOrderGroup(user, parsed.data);
  return NextResponse.json({ group }, { status: 201 });
}

