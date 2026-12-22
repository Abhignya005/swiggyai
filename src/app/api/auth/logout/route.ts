import { NextResponse } from "next/server";
import {
  buildClearSessionCookieHeader,
  extractRawTokenFromRequest,
  revokeToken,
} from "@/lib/auth/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/logout
 * Revokes the active session/Bearer token in DB and clears the HttpOnly cookie.
 */
export async function POST(request: Request) {
  const raw = extractRawTokenFromRequest(request);
  const revoked = raw ? await revokeToken(raw) : false;

  return NextResponse.json(
    { ok: true, revoked },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildClearSessionCookieHeader(),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

