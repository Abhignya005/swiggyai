import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth/rbac";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { listAnomalyEvents } from "@/lib/security/anomaly";
import { verifyIntegrityChain } from "@/lib/security/integrity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const scope = new URL(request.url).searchParams.get("scope") || "audit";
  const [chain, anomalies] = await Promise.all([
    verifyIntegrityChain(scope),
    listAnomalyEvents(20),
  ]);
  return NextResponse.json({ integrity_chain: chain, anomalies });
}
