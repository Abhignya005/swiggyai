import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { provisionUserWithToken } from "@/lib/auth/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_EVAL_TTL_SECONDS = Math.max(
  60,
  Math.min(86400, Number(process.env.EVAL_TOKEN_TTL_SECONDS || 3600))
);

const RATE_LIMIT_PER_MIN = Math.max(
  5,
  Number(process.env.EVAL_TOKEN_RATE_LIMIT_PER_MIN || 120)
);

const evalTokenSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  diet: z.string().optional(),
  diet_preference: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  default_city: z.string().optional(),
  address: z.string().max(300).optional(),
  delivery_address: z.string().max(300).optional(),
  budget: z.coerce.number().int().min(1).max(1_000_000).optional(),
  monthly_budget_inr: z.coerce.number().int().min(1).max(1_000_000).optional(),
  default_budget_inr: z.coerce.number().int().min(1).max(1_000_000).optional(),
  label: z.string().max(64).optional(),
  ttl_seconds: z.number().int().min(60).max(86400).optional(),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`eval-token:${ip}`, RATE_LIMIT_PER_MIN, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: `Too many eval token requests. Retry in ${rl.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Referrer-Policy": "no-referrer",
        },
      }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      body = JSON.parse(raw) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = evalTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "INVALID_INPUT",
        message: "Invalid profile fields.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const ttlSeconds = Math.min(
    86400,
    parsed.data.ttl_seconds ?? DEFAULT_EVAL_TTL_SECONDS
  );

  const result = await provisionUserWithToken({
    name: parsed.data.name,
    email: parsed.data.email,
    diet: parsed.data.diet as never,
    diet_preference: parsed.data.diet_preference as never,
    allergens: parsed.data.allergens as never,
    city: parsed.data.city,
    default_city: parsed.data.default_city,
    delivery_address: parsed.data.delivery_address ?? parsed.data.address,
    monthly_budget_inr:
      parsed.data.budget ??
      parsed.data.default_budget_inr ??
      parsed.data.monthly_budget_inr,
    label: parsed.data.label || "eval-token",
    ttl_seconds: ttlSeconds,
    is_eval_user: true,
  });

  return NextResponse.json(
    {
      token: result.bearer_token,
      access_token: result.bearer_token,
      bearer_token: result.bearer_token,
      token_type: result.token_type,
      token_prefix: result.token_prefix,
      scopes: result.scopes,
      expires_at: result.expires_at,
      ttl_seconds: ttlSeconds,
      user_id: result.user.id,
      user: result.user,
      mcp_endpoint: "/mcp",
    },
    {
      status: 201,
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    }
  );
}
