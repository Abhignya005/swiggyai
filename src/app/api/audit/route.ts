import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getRecentAuditLogs } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const sp = new URL(request.url).searchParams;
  const limit = Math.min(100, Math.max(5, Number(sp.get("limit") || 40)));
  const logs = await getRecentAuditLogs(limit, user.id);
  return NextResponse.json({ logs });
}

