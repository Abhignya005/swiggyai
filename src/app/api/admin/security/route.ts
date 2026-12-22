import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { isAdmin } from "@/lib/auth/rbac";
import { getGenieGuardDashboard } from "@/lib/security/genieguard";
import { ensureDatabaseReady } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["APPROVED", "REJECTED"]),
});

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isAdmin(user)) {
    return NextResponse.json({ error: "FORBIDDEN", message: "ADMIN role required." }, { status: 403 });
  }
  return NextResponse.json(await getGenieGuardDashboard());
}

export async function PATCH(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!isAdmin(user)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const parsed = reviewSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const db = await ensureDatabaseReady();
  await db.run(
    `UPDATE content_quarantine SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
    [parsed.data.status, user.id, new Date().toISOString(), parsed.data.id]
  );
  return NextResponse.json({ ok: true });
}

