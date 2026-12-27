import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, trackOrder } from "@/lib/commerce/kernel";
import { createOrderDispute, listDisputesForOrder } from "@/lib/v6/disputes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  category: z.enum([
    "MISSING_ITEM",
    "WRONG_ITEM",
    "DAMAGED_PACKAGING",
    "DELAYED_ORDER",
    "CHARGE_ISSUE",
    "QUALITY_ISSUE",
  ]),
  description: z.string().trim().min(5, "Please describe the issue briefly.").max(500),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  try {
    await trackOrder(user, id);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
  return NextResponse.json({ disputes: listDisputesForOrder(id, user.id) });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message || "Invalid issue report." },
      { status: 400 }
    );
  }

  try {
    await trackOrder(user, id);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }

  const dispute = createOrderDispute({
    order_id: id,
    user_id: user.id,
    category: parsed.data.category,
    description: parsed.data.description,
  });

  return NextResponse.json({ dispute }, { status: 201 });
}

