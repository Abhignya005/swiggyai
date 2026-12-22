import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import type { UserProfile } from "../types";

export type PaymentProviderName = "mock" | "razorpay_test";

export function getActivePaymentProvider(): PaymentProviderName {
  if (
    process.env.PAYMENT_PROVIDER === "razorpay_test" &&
    process.env.RAZORPAY_KEY_ID?.trim() &&
    process.env.RAZORPAY_KEY_SECRET?.trim()
  ) {
    return "razorpay_test";
  }
  return "mock";
}

/**
 * Verifies HMAC-SHA256 webhook/payment signature in constant time.
 */
export function verifyHmacSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Initiates a server-priced sandbox payment for an order owned by the user.
 * Never trusts client-supplied monetary amounts!
 */
export async function initiateOrderPayment(
  user: UserProfile,
  orderId: string
): Promise<{
  payment_id: string;
  order_id: string;
  provider: PaymentProviderName;
  provider_order_id: string;
  amount_paise: number;
  currency: "INR";
  status: string;
  note: string;
}> {
  const db = await ensureDatabaseReady();
  const order = await db.get<{
    id: string;
    user_id: string;
    total_inr: number;
    status: string;
  }>(`SELECT id, user_id, total_inr, status FROM orders WHERE id = ? AND user_id = ?`, [
    orderId,
    user.id,
  ]);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status === "CANCELLED") throw new Error("ORDER_CANCELLED");

  const provider = getActivePaymentProvider();
  const amountPaise = Math.round(Number(order.total_inr) * 100);
  const paymentId = `pay_${crypto.randomUUID().slice(0, 10)}`;
  const providerOrderId =
    provider === "razorpay_test"
      ? `order_rzp_${crypto.randomUUID().slice(0, 10)}`
      : `order_mock_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO payments (
      id, order_id, user_id, provider, provider_order_id, amount_paise,
      currency, status, signature_verified, metadata_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'INR', 'CREATED', 0, '{}', ?, ?)`,
    [paymentId, order.id, user.id, provider, providerOrderId, amountPaise, now, now]
  );

  return {
    payment_id: paymentId,
    order_id: order.id,
    provider,
    provider_order_id: providerOrderId,
    amount_paise: amountPaise,
    currency: "INR",
    status: "CREATED",
    note:
      provider === "razorpay_test"
        ? "Razorpay TEST sandbox initialized (no real money charged)."
        : "Mock payment sandbox initialized (configure RAZORPAY_KEY_ID/SECRET for test gateway).",
  };
}

/**
 * Idempotent payment webhook processor with HMAC-SHA256 verification.
 * Never marks an order paid solely based on a frontend callback!
 */
export async function processPaymentWebhook(input: {
  raw_body: string;
  signature: string | null;
  provider: PaymentProviderName;
}): Promise<{ ok: boolean; status: string; deduplicated?: boolean }> {
  const secret =
    input.provider === "razorpay_test"
      ? process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || ""
      : process.env.MOCK_PAYMENT_WEBHOOK_SECRET || "twiggy-mock-webhook-secret";

  if (!input.signature || !secret || !verifyHmacSignature(input.raw_body, input.signature, secret)) {
    throw new Error("INVALID_WEBHOOK_SIGNATURE");
  }

  const event = JSON.parse(input.raw_body) as {
    event_id: string;
    event_type: "payment.captured" | "payment.failed" | "payment.refunded";
    provider_order_id: string;
    provider_payment_id?: string;
  };
  if (!event.event_id || !event.provider_order_id) {
    throw new Error("INVALID_WEBHOOK_PAYLOAD");
  }

  const payloadHash = crypto.createHash("sha256").update(input.raw_body).digest("hex");
  const now = new Date().toISOString();

  return withTransaction(async (tx) => {
    const existing = await tx.get<{ event_id: string }>(
      `SELECT event_id FROM payment_webhook_events WHERE event_id = ?`,
      [event.event_id]
    );
    if (existing) {
      return { ok: true, status: "DUPLICATE_IGNORED", deduplicated: true };
    }

    await tx.run(
      `INSERT INTO payment_webhook_events (event_id, provider, event_type, payload_hash, processed_at)
       VALUES (?, ?, ?, ?, ?)`,
      [event.event_id, input.provider, event.event_type, payloadHash, now]
    );

    const nextStatus =
      event.event_type === "payment.captured"
        ? "PAID"
        : event.event_type === "payment.refunded"
          ? "REFUNDED"
          : "FAILED";

    await tx.run(
      `UPDATE payments
       SET status = ?, provider_payment_id = ?, signature_verified = 1, updated_at = ?
       WHERE provider_order_id = ?`,
      [nextStatus, event.provider_payment_id ?? null, now, event.provider_order_id]
    );

    return { ok: true, status: nextStatus, deduplicated: false };
  });
}

