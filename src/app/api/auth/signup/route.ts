import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { hashPassword } from "@/lib/auth/password";
import { buildSessionCookieHeader, provisionUserWithToken } from "@/lib/auth/tokens";
import { ensureDatabaseReady } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signupSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  name: z.string().trim().min(1).max(120).optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  city: z.string().trim().min(1).max(60).optional(),
  address: z.string().trim().max(300).optional(),
  budget: z.coerce.number().int().min(1).max(1_000_000).optional(),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`auth-signup:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message: `Too many sign-up attempts. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const parsed = signupSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", message: parsed.error.issues[0]?.message || "Invalid sign-up details.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const emailLower = parsed.data.email.toLowerCase();
  const db = await ensureDatabaseReady();
  const existing = await db.get<{ id: string }>(
    `SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1`,
    [emailLower]
  );
  if (existing) {
    return NextResponse.json(
      { error: "EMAIL_EXISTS", message: "An account with this email already exists. Please log in instead." },
      { status: 409 }
    );
  }

  const passwordHash = hashPassword(parsed.data.password);
  const res = await provisionUserWithToken({
    email: emailLower,
    password_hash: passwordHash,
    name: parsed.data.name || emailLower.split("@")[0],
    diet: parsed.data.diet as never,
    allergens: parsed.data.allergens,
    city: parsed.data.city || "Bengaluru",
    delivery_address: parsed.data.address ?? null,
    monthly_budget_inr: parsed.data.budget ?? 6000,
    role: "CUSTOMER",
    is_eval_user: false,
    label: "account-signup",
    ttl_seconds: 86400 * 7,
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
        "Set-Cookie": buildSessionCookieHeader(res.bearer_token, 86400 * 7),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

