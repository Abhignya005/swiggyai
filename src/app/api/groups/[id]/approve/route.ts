import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { approveGroupOrder } from "@/lib/commerce/groups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  return NextResponse.json(await approveGroupOrder(user, id));
}

