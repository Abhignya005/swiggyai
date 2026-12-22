import { NextResponse } from "next/server";
import {
  buildSessionCookieHeader,
  extractRawTokenFromRequest,
  renewUserSession,
} from "@/lib/auth/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/renew
 * Rotates the caller's token while preserving the exact user_id, cart, orders & preferences.
 * Old token is immediately revoked atomically.
 */
export async function POST(request: Request) {
  const raw = extractRawTokenFromRequest(request);
  if (!raw) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const renewed = await renewUserSession(raw, 86400);
  if (!renewed) {
    return NextResponse.json(
      { error: "SESSION_EXPIRED", message: "Session is invalid, expired, or revoked." },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      token: renewed.bearer_token,
      bearer_token: renewed.bearer_token,
      token_prefix: renewed.token_prefix,
      expires_at: renewed.expires_at,
      user_id: renewed.user.id,
      user: renewed.user,
      scopes: renewed.scopes,
    },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildSessionCookieHeader(renewed.bearer_token, 86400),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

