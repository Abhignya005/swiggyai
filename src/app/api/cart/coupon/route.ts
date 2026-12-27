import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  CommerceError,
  applyCouponToCart,
  removeCouponFromCart,
} from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const applySchema = z.object({
  code: z.string().trim().min(3).max(40),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = applySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_CODE", message: "Enter a valid coupon code." },
      { status: 400 }
    );
  }

  try {
    const cart = await applyCouponToCart(user, parsed.data.code);
    return NextResponse.json({ cart });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

export async function DELETE(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const cart = await removeCouponFromCart(user);
  return NextResponse.json({ cart });
}
