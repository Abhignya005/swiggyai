import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import { generateBearerToken, hashBearerToken } from "../policy/engine";
import {
  ALL_DIET_PREFERENCES,
  type DietPreference,
  type UserProfile,
  type UserRole,
} from "../types";
import { normalizeAllergenList } from "../policy/engine";

export const SESSION_COOKIE_NAME = "tg_session";

interface UserRow {
  id: string;
  email: string | null;
  name: string;
  role?: UserRole;
  merchant_restaurant_id?: string | null;
  strict_allergy_mode?: number;
  monthly_budget_inr?: number;
  diet_preference: DietPreference;
  allergens_json: string;
  default_city: string;
  delivery_address?: string | null;
  password_hash?: string | null;
  is_eval_user: number;
  created_at: string;
  updated_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role || (row.is_eval_user ? "EVAL" : "CUSTOMER"),
    merchant_restaurant_id: row.merchant_restaurant_id ?? null,
    strict_allergy_mode: Boolean(row.strict_allergy_mode),
    monthly_budget_inr: Number(row.monthly_budget_inr ?? 6000),
    diet_preference: row.diet_preference,
    allergens: JSON.parse(row.allergens_json || "[]") as string[],
    default_city: row.default_city,
    delivery_address: row.delivery_address ?? null,
    is_eval_user: Boolean(row.is_eval_user),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface ProvisionUserInput {
  name?: string;
  email?: string;
  password_hash?: string | null;
  role?: UserRole;
  merchant_restaurant_id?: string | null;
  diet_preference?: DietPreference;
  diet?: DietPreference;
  allergens?: string[];
  strict_allergy_mode?: boolean;
  monthly_budget_inr?: number;
  default_city?: string;
  city?: string;
  delivery_address?: string | null;
  address?: string | null;
  label?: string;
  is_eval_user?: boolean;
  ttl_seconds?: number;
}

export interface ProvisionUserResult {
  user: UserProfile;
  bearer_token: string;
  token_prefix: string;
  token_type: "Bearer";
  scopes: string[];
  expires_at: string | null;
}

function normalizeDiet(raw?: string): DietPreference {
  const upper = (raw || "ANY").toUpperCase().replace(/[\s-]+/g, "_");
  if (ALL_DIET_PREFERENCES.includes(upper as DietPreference)) {
    return upper as DietPreference;
  }
  if (upper === "VEGETARIAN") return "VEG";
  if (upper === "EGG") return "EGGETARIAN";
  return "ANY";
}

function normalizeAllergens(raw?: string[]): string[] {
  return normalizeAllergenList(raw);
}

export function buildScopesForRole(role: UserRole): string[] {
  if (role === "ADMIN") {
    return [
      "mcp:read",
      "mcp:write",
      "orders:read",
      "orders:write",
      "merchant:manage",
      "admin:security",
      "admin:observability",
    ];
  }
  if (role === "MERCHANT") {
    return ["mcp:read", "orders:read", "merchant:manage"];
  }
  return ["mcp:read", "mcp:write", "orders:read", "orders:write"];
}

/**
 * Provisions a fresh isolated user + profile + empty cart + scoped Bearer token.
 * Note: Role defaults to EVAL/CUSTOMER; callers MUST NEVER allow untrusted clients to pass ADMIN/MERCHANT.
 */
export async function provisionUserWithToken(
  input: ProvisionUserInput = {}
): Promise<ProvisionUserResult> {
  const db = await ensureDatabaseReady();
  const now = new Date();
  const nowIso = now.toISOString();
  const suffix = crypto.randomUUID().slice(0, 8);

  const isEval = input.is_eval_user !== false;
  const role: UserRole = input.role ?? (isEval ? "EVAL" : "CUSTOMER");
  const userId = `usr_${isEval ? "eval" : "app"}_${suffix}`;
  const diet = normalizeDiet(input.diet_preference ?? input.diet);
  const allergens = normalizeAllergens(input.allergens);
  const city = (input.default_city ?? input.city ?? "Bengaluru").trim() || "Bengaluru";
  const name = (input.name || `Eval User ${suffix}`).trim();
  const email = input.email || `${userId}@twiggy.local`;
  const strictAllergy = Boolean(input.strict_allergy_mode);
  const rawBudget = Number(input.monthly_budget_inr);
  const monthlyBudget = Number.isFinite(rawBudget) && rawBudget >= 1
    ? Math.min(1_000_000, Math.round(rawBudget))
    : 6000;
  const deliveryAddress = (input.delivery_address ?? input.address ?? null)
    ? String(input.delivery_address ?? input.address).trim().slice(0, 300)
    : null;

  const { rawToken, tokenHash, tokenPrefix } = generateBearerToken();
  const scopes = buildScopesForRole(role);
  const expiresAt = input.ttl_seconds
    ? new Date(now.getTime() + input.ttl_seconds * 1000).toISOString()
    : null;

  await db.run(
    `INSERT INTO users (
      id, email, name, role, merchant_restaurant_id, strict_allergy_mode, monthly_budget_inr,
      diet_preference, allergens_json, default_city, delivery_address, password_hash, is_eval_user, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      email,
      name,
      role,
      input.merchant_restaurant_id ?? null,
      strictAllergy ? 1 : 0,
      monthlyBudget,
      diet,
      JSON.stringify(allergens),
      city,
      deliveryAddress,
      input.password_hash ?? null,
      isEval ? 1 : 0,
      nowIso,
      nowIso,
    ]
  );

  await db.run(
    `INSERT INTO carts (id, user_id, restaurant_id, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?)`,
    [`cart_${userId}`, userId, nowIso, nowIso]
  );

  await db.run(
    `INSERT INTO bearer_tokens (
      id, user_id, token_hash, token_prefix, label, scopes_json, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `tok_${crypto.randomUUID().slice(0, 12)}`,
      userId,
      tokenHash,
      tokenPrefix,
      input.label || (isEval ? "eval-token" : "session"),
      JSON.stringify(scopes),
      expiresAt,
      nowIso,
    ]
  );

  const user: UserProfile = {
    id: userId,
    email,
    name,
    role,
    merchant_restaurant_id: input.merchant_restaurant_id ?? null,
    strict_allergy_mode: strictAllergy,
    monthly_budget_inr: monthlyBudget,
    diet_preference: diet,
    allergens,
    default_city: city,
    delivery_address: deliveryAddress,
    is_eval_user: isEval,
    created_at: nowIso,
    updated_at: nowIso,
  };

  return {
    user,
    bearer_token: rawToken,
    token_prefix: tokenPrefix,
    token_type: "Bearer",
    scopes,
    expires_at: expiresAt,
  };
}

export async function issueTokenForExistingUser(
  userId: string,
  label = "login-session",
  ttlSeconds = 86400 * 7
): Promise<ProvisionUserResult | null> {
  const db = await ensureDatabaseReady();
  const row = await db.get<UserRow>(`SELECT * FROM users WHERE id = ?`, [userId]);
  if (!row) return null;

  const user = mapUserRow(row);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = ttlSeconds ? new Date(now.getTime() + ttlSeconds * 1000).toISOString() : null;
  const { rawToken, tokenHash, tokenPrefix } = generateBearerToken();
  const scopes = buildScopesForRole(user.role);

  await db.run(
    `INSERT INTO bearer_tokens (
      id, user_id, token_hash, token_prefix, label, scopes_json, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `tok_${crypto.randomUUID().slice(0, 12)}`,
      user.id,
      tokenHash,
      tokenPrefix,
      label,
      JSON.stringify(scopes),
      expiresAt,
      nowIso,
    ]
  );

  return {
    user,
    bearer_token: rawToken,
    token_prefix: tokenPrefix,
    token_type: "Bearer",
    scopes,
    expires_at: expiresAt,
  };
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractCookieToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const part of pairs) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() === SESSION_COOKIE_NAME) {
      const val = rest.join("=").trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

export function extractRawTokenFromRequest(request: Request): string | null {
  return (
    extractBearerToken(request.headers.get("authorization")) ||
    extractCookieToken(request.headers.get("cookie"))
  );
}

export async function authenticateRawToken(rawToken: string | null): Promise<UserProfile | null> {
  if (!rawToken) return null;
  const db = await ensureDatabaseReady();
  const tokenHash = hashBearerToken(rawToken);
  const nowIso = new Date().toISOString();

  const row = await db.get<
    UserRow & {
      token_id: string;
      expires_at: string | null;
      revoked_at: string | null;
    }
  >(
    `SELECT u.*, bt.id AS token_id, bt.expires_at, bt.revoked_at
     FROM bearer_tokens bt
     INNER JOIN users u ON u.id = bt.user_id
     WHERE bt.token_hash = ?`,
    [tokenHash]
  );

  if (!row) return null;
  if (row.revoked_at) return null;
  if (row.expires_at && row.expires_at < nowIso) return null;

  await db.run(`UPDATE bearer_tokens SET last_used_at = ? WHERE id = ?`, [
    nowIso,
    row.token_id,
  ]);

  return mapUserRow(row);
}

export async function authenticateBearerToken(
  authHeader: string | null
): Promise<UserProfile | null> {
  return authenticateRawToken(extractBearerToken(authHeader));
}

export async function authenticateRequest(request: Request): Promise<UserProfile | null> {
  return authenticateRawToken(extractRawTokenFromRequest(request));
}

/**
 * Rotates a user's session token while strictly preserving the exact user_id,
 * cart, orders, preferences, and role. Revokes the old token atomically.
 */
export async function renewUserSession(
  oldRawToken: string,
  ttlSeconds = 3600 * 24
): Promise<ProvisionUserResult | null> {
  const db = await ensureDatabaseReady();
  const oldHash = hashBearerToken(oldRawToken);
  const now = new Date();
  const nowIso = now.toISOString();

  return withTransaction(async (tx) => {
    const row = await tx.get<
      UserRow & { token_id: string; expires_at: string | null; revoked_at: string | null }
    >(
      `SELECT u.*, bt.id AS token_id, bt.expires_at, bt.revoked_at
       FROM bearer_tokens bt
       INNER JOIN users u ON u.id = bt.user_id
       WHERE bt.token_hash = ?`,
      [oldHash]
    );
    if (!row || row.revoked_at) return null;
    if (row.expires_at && row.expires_at < nowIso) return null;

    await tx.run(`UPDATE bearer_tokens SET revoked_at = ? WHERE id = ?`, [
      nowIso,
      row.token_id,
    ]);

    const user = mapUserRow(row);
    const { rawToken, tokenHash, tokenPrefix } = generateBearerToken();
    const scopes = buildScopesForRole(user.role);
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();

    await tx.run(
      `INSERT INTO bearer_tokens (
        id, user_id, token_hash, token_prefix, label, scopes_json, expires_at, created_at
      ) VALUES (?, ?, ?, ?, 'renewed-session', ?, ?, ?)`,
      [
        `tok_${crypto.randomUUID().slice(0, 12)}`,
        user.id,
        tokenHash,
        tokenPrefix,
        JSON.stringify(scopes),
        expiresAt,
        nowIso,
      ]
    );

    return {
      user,
      bearer_token: rawToken,
      token_prefix: tokenPrefix,
      token_type: "Bearer",
      scopes,
      expires_at: expiresAt,
    };
  });
}

export async function revokeToken(rawToken: string): Promise<boolean> {
  const db = await ensureDatabaseReady();
  const res = await db.run(
    `UPDATE bearer_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`,
    [new Date().toISOString(), hashBearerToken(rawToken)]
  );
  return res.changes > 0;
}

export function buildSessionCookieHeader(rawToken: string, maxAgeSeconds = 86400): string {
  const isProd = process.env.NODE_ENV === "production";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${isProd ? "; Secure" : ""}`;
}

export function buildClearSessionCookieHeader(): string {
  const isProd = process.env.NODE_ENV === "production";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isProd ? "; Secure" : ""}`;
}

export async function requireUserFromRequest(request: Request): Promise<UserProfile> {
  const user = await authenticateRequest(request);
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}
