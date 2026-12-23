import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { buildSessionCookieHeader, issueTokenForExistingUser } from "@/lib/auth/tokens";
import { ensureDatabaseReady } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`auth-login:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message: `Too many login attempts. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const parsed = loginSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: "Enter a valid email and password." },
      { status: 400 }
    );
  }

  const emailLower = parsed.data.email.toLowerCase();
  const db = await ensureDatabaseReady();
  const row = await db.get<{ id: string; password_hash: string | null }>(
    `SELECT id, password_hash FROM users WHERE LOWER(email) = ? LIMIT 1`,
    [emailLower]
  );

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return NextResponse.json(
      { error: "INVALID_CREDENTIALS", message: "Incorrect email or password." },
      { status: 401 }
    );
  }

  const issued = await issueTokenForExistingUser(row.id, "account-login", 86400 * 7);
  if (!issued) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  return NextResponse.json(
    {
      user: issued.user,
      token: issued.bearer_token,
      token_prefix: issued.token_prefix,
      expires_at: issued.expires_at,
      scopes: issued.scopes,
    },
    {
      status: 200,
      headers: {
        "Set-Cookie": buildSessionCookieHeader(issued.bearer_token, 86400 * 7),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

