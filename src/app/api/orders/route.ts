import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  CommerceError,
  listOrdersForUser,
  placeOrder,
} from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const placeSchema = z.object({
  confirmation_id: z.string().min(1),
  confirm_high_value: z.boolean().optional().default(false),
  step_up_ack: z.string().optional(),
  idempotency_key: z.string().min(1).max(128).optional(),
  payment_method: z.enum(["UPI", "COD", "CARD"]).optional(),
  payment_upi_id: z.string().trim().max(80).optional(),
  delivery_address: z.string().trim().max(300).optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const orders = await listOrdersForUser(user);
  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = placeSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const headerIdem = request.headers.get("idempotency-key")?.trim();
    const order = await placeOrder(
      user,
      {
        ...parsed.data,
        idempotency_key: parsed.data.idempotency_key ?? headerIdem,
        require_delivery_address: true,
      },
      "rest"
    );
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json(
        { error: err.code, message: err.message, details: err.details ?? {} },
        { status: err.httpStatus }
      );
    }
    throw err;
  }
}

