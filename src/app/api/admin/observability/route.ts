import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { isAdmin } from "@/lib/auth/rbac";
import { getObservabilityDashboard } from "@/lib/observability/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isAdmin(user)) {
    return NextResponse.json({ error: "FORBIDDEN", message: "ADMIN role required." }, { status: 403 });
  }
  return NextResponse.json(await getObservabilityDashboard());
}

