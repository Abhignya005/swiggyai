import { NextResponse } from "next/server";
import { z } from "zod";
import { provisionUserWithToken } from "@/lib/auth/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const evalTokenSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  diet: z.string().optional(),
  diet_preference: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  default_city: z.string().optional(),
  label: z.string().max(64).optional(),
  ttl_seconds: z.number().int().min(60).max(86400 * 30).optional(),
});

/**
 * POST /api/eval/token
 * Provisions a fresh isolated user + profile + scoped Bearer token.
 * Exact contract required by India AI Open Round 2 & automated eval suites.
 */
export async function POST(request: Request) {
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

  const result = await provisionUserWithToken({
    name: parsed.data.name,
    email: parsed.data.email,
    diet: parsed.data.diet as never,
    diet_preference: parsed.data.diet_preference as never,
    allergens: parsed.data.allergens as never,
    city: parsed.data.city,
    default_city: parsed.data.default_city,
    label: parsed.data.label || "eval-token",
    ttl_seconds: parsed.data.ttl_seconds,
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
      user_id: result.user.id,
      user: result.user,
      mcp_endpoint: "/mcp",
    },
    { status: 201 }
  );
}

