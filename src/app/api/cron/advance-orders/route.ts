import { NextResponse } from "next/server";
import { advanceAllActiveOrders } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET & POST /api/cron/advance-orders
 * Vercel Cron invokes GET with Authorization: Bearer <CRON_SECRET>.
 * External schedulers/workers may invoke POST with x-cron-secret or Bearer header.
 */
async function handleTick(request: Request) {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (configuredSecret) {
    const headerSecret = request.headers.get("x-cron-secret");
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (headerSecret !== configuredSecret && bearer !== configuredSecret) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        error: "CRON_SECRET_NOT_CONFIGURED",
        message: "Set CRON_SECRET to enable cron ticker in production.",
      },
      { status: 503 }
    );
  }

  const result = await advanceAllActiveOrders();
  return NextResponse.json({ ok: true, ...result, timestamp: new Date().toISOString() });
}

export async function GET(request: Request) {
  return handleTick(request);
}

export async function POST(request: Request) {
  return handleTick(request);
}
