import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, getMenu } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await context.params;
  const sp = new URL(request.url).searchParams;
  try {
    const res = await getMenu(
      user,
      {
        restaurant_id: id,
        include_blocked: sp.get("include_blocked") !== "false",
        category: sp.get("category") || undefined,
        query: sp.get("query") || undefined,
        max_price_inr: sp.get("max_price_inr") ? Number(sp.get("max_price_inr")) : undefined,
        include_raw_for_audit: sp.get("audit_raw") === "true",
      },
      "rest"
    );
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }
}

