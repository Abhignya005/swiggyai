import { NextResponse } from "next/server";
import { processPaymentWebhook } from "@/lib/payments/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature =
    request.headers.get("x-razorpay-signature") ||
    request.headers.get("x-webhook-signature");
  const provider =
    request.headers.get("x-razorpay-signature") ? "razorpay_test" : "mock";

  try {
    const res = await processPaymentWebhook({
      raw_body: rawBody,
      signature,
      provider,
    });
    return NextResponse.json(res);
  } catch (err) {
    const code = err instanceof Error ? err.message : "WEBHOOK_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}

