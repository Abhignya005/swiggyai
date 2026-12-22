import { NextResponse } from "next/server";
import { advanceAllActiveOrders } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/cron/advance-orders
 * Optional proactive cron/worker ticker for hosted deployments (Vercel Cron, Railway, etc.).
 * Requires CRON_SECRET via `x-cron-secret` or `Authorization: Bearer <secret>` when configured.
 */
export async function POST(request: Request) {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (configuredSecret) {
    const headerSecret = request.headers.get("x-cron-secret");
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (headerSecret !== configuredSecret && bearer !== configuredSecret) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "CRON_SECRET_NOT_CONFIGURED", message: "Set CRON_SECRET to enable cron ticker in production." },
      { status: 503 }
    );
  }

  const result = await advanceAllActiveOrders();
  return NextResponse.json({ ok: true, ...result, timestamp: new Date().toISOString() });
}

