import crypto from "node:crypto";
import { ensureDatabaseReady } from "../db";
import { generateBearerToken, hashBearerToken } from "../policy/engine";
import {
  ALL_ALLERGEN_TAGS,
  ALL_DIET_PREFERENCES,
  type AllergenTag,
  type DietPreference,
  type UserProfile,
} from "../types";

interface UserRow {
  id: string;
  email: string | null;
  name: string;
  diet_preference: DietPreference;
  allergens_json: string;
  default_city: string;
  is_eval_user: number;
  created_at: string;
  updated_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    diet_preference: row.diet_preference,
    allergens: JSON.parse(row.allergens_json || "[]") as AllergenTag[],
    default_city: row.default_city,
    is_eval_user: Boolean(row.is_eval_user),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface ProvisionUserInput {
  name?: string;
  email?: string;
  diet_preference?: DietPreference;
  diet?: DietPreference;
  allergens?: AllergenTag[];
  default_city?: string;
  city?: string;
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

function normalizeAllergens(raw?: string[]): AllergenTag[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<AllergenTag>();
  for (const item of raw) {
    const upper = String(item).toUpperCase().replace(/[\s-]+/g, "_");
    if (upper === "PEANUT") valid.add("PEANUTS");
    else if (upper === "NUT" || upper === "NUTS" || upper === "TREE_NUT") valid.add("TREE_NUTS");
    else if (ALL_ALLERGEN_TAGS.includes(upper as AllergenTag)) {
      valid.add(upper as AllergenTag);
    }
  }
  return Array.from(valid);
}

/**
 * Provisions a fresh isolated user + profile + empty cart + scoped Bearer token.
 * Used directly by POST /api/eval/token and the Web App's "Mint Eval Token" button.
 */
export async function provisionUserWithToken(
  input: ProvisionUserInput = {}
): Promise<ProvisionUserResult> {
  const db = await ensureDatabaseReady();
  const now = new Date();
  const nowIso = now.toISOString();
  const suffix = crypto.randomUUID().slice(0, 8);

  const userId = `usr_${input.is_eval_user === false ? "app" : "eval"}_${suffix}`;
  const diet = normalizeDiet(input.diet_preference ?? input.diet);
  const allergens = normalizeAllergens(input.allergens);
  const city = (input.default_city ?? input.city ?? "Bengaluru").trim() || "Bengaluru";
  const name = (input.name || `Eval User ${suffix}`).trim();
  const email = input.email || `${userId}@twiggy.local`;

  const { rawToken, tokenHash, tokenPrefix } = generateBearerToken();
  const scopes = ["mcp:read", "mcp:write", "orders:read", "orders:write"];
  const expiresAt = input.ttl_seconds
    ? new Date(now.getTime() + input.ttl_seconds * 1000).toISOString()
    : null;

  await db.run(
    `INSERT INTO users (
      id, email, name, diet_preference, allergens_json, default_city,
      is_eval_user, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      email,
      name,
      diet,
      JSON.stringify(allergens),
      city,
      input.is_eval_user === false ? 0 : 1,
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
      input.label || "eval-token",
      JSON.stringify(scopes),
      expiresAt,
      nowIso,
    ]
  );

  const user: UserProfile = {
    id: userId,
    email,
    name,
    diet_preference: diet,
    allergens,
    default_city: city,
    is_eval_user: input.is_eval_user !== false,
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

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function authenticateBearerToken(
  authHeader: string | null
): Promise<UserProfile | null> {
  const rawToken = extractBearerToken(authHeader);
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

export async function requireUserFromRequest(request: Request): Promise<UserProfile> {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

