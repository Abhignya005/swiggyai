import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, cancelOrder } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  reason: z.string().max(200).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  try {
    const order = await cancelOrder(
      user,
      id,
      parsed.success ? parsed.data.reason : undefined,
      "rest"
    );
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

