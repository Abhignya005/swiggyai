import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { initiateOrderPayment } from "@/lib/payments/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ order_id: z.string().min(1) });

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }

  try {
    const payment = await initiateOrderPayment(user, parsed.data.order_id);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "PAYMENT_FAILED";
    return NextResponse.json(
      { error: code },
      { status: code === "ORDER_NOT_FOUND" ? 404 : 409 }
    );
  }
}

