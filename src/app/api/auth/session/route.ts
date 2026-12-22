import { NextResponse } from "next/server";
import {
  authenticateRequest,
  buildSessionCookieHeader,
  extractBearerToken,
  provisionUserWithToken,
} from "@/lib/auth/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  return NextResponse.json({ authenticated: true, user });
}

/**
 * POST /api/auth/session
 * Sets an HttpOnly, SameSite=Lax, Secure (prod) cookie for browser sessions.
 * - If Authorization: Bearer is supplied, validates it and binds it to the cookie (preserves identity!).
 * - Otherwise creates a fresh CUSTOMER session.
 */
export async function POST(request: Request) {
  const existingBearer = extractBearerToken(request.headers.get("authorization"));
  if (existingBearer) {
    const user = await authenticateRequest(request);
    if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    return NextResponse.json(
      { user, authenticated: true, token_prefix: existingBearer.slice(0, 14) },
      {
        status: 200,
        headers: {
          "Set-Cookie": buildSessionCookieHeader(existingBearer, 86400),
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    diet?: string;
    allergens?: string[];
    city?: string;
  };
  const res = await provisionUserWithToken({
    name: body.name || "Twiggy Guest",
    diet: body.diet as never,
    allergens: body.allergens as never,
    city: body.city || "Bengaluru",
    role: "CUSTOMER",
    is_eval_user: false,
    label: "browser-session",
    ttl_seconds: 86400,
  });

  return NextResponse.json(
    {
      user: res.user,
      token: res.bearer_token,
      token_prefix: res.token_prefix,
      expires_at: res.expires_at,
      scopes: res.scopes,
    },
    {
      status: 201,
      headers: {
        "Set-Cookie": buildSessionCookieHeader(res.bearer_token, 86400),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

