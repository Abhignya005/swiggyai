import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getDecisionReceiptForUser, listDecisionReceiptsForUser } from "@/lib/v6/decision-receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    const receipt = getDecisionReceiptForUser(id, user.id);
    if (!receipt) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ receipt });
  }

  return NextResponse.json({ receipts: listDecisionReceiptsForUser(user.id) });
}

