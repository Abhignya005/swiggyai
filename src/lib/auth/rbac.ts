import type { UserProfile, UserRole } from "../types";

export const ALL_USER_ROLES: UserRole[] = [
  "CUSTOMER",
  "MERCHANT",
  "ADMIN",
  "EVAL",
];

export type Permission =
  | "food:read"
  | "cart:write"
  | "order:write"
  | "order:read_own"
  | "group:write"
  | "memory:write"
  | "analytics:read_own"
  | "notifications:write"
  | "merchant:manage_own"
  | "admin:security_read"
  | "admin:observability_read"
  | "admin:quarantine_review";

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  CUSTOMER: new Set([
    "food:read",
    "cart:write",
    "order:write",
    "order:read_own",
    "group:write",
    "memory:write",
    "analytics:read_own",
    "notifications:write",
  ]),
  EVAL: new Set([
    "food:read",
    "cart:write",
    "order:write",
    "order:read_own",
    "group:write",
    "memory:write",
    "analytics:read_own",
    "notifications:write",
  ]),
  MERCHANT: new Set([
    "food:read",
    "cart:write",
    "order:write",
    "order:read_own",
    "merchant:manage_own",
  ]),
  ADMIN: new Set([
    "food:read",
    "cart:write",
    "order:write",
    "order:read_own",
    "group:write",
    "memory:write",
    "analytics:read_own",
    "notifications:write",
    "merchant:manage_own",
    "admin:security_read",
    "admin:observability_read",
    "admin:quarantine_review",
  ]),
};

export function hasPermission(
  user: Pick<UserProfile, "role">,
  permission: Permission
): boolean {
  const role: UserRole = user.role || "CUSTOMER";
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function canManageRestaurant(
  user: Pick<UserProfile, "role" | "merchant_restaurant_id">,
  restaurantId: string
): boolean {
  if (user.role === "ADMIN") return true;
  if (user.role === "MERCHANT" && user.merchant_restaurant_id === restaurantId) {
    return true;
  }
  return false;
}

export function isAdmin(user: Pick<UserProfile, "role">): boolean {
  return user.role === "ADMIN";
}

export function isMerchantOrAdmin(user: Pick<UserProfile, "role">): boolean {
  return user.role === "MERCHANT" || user.role === "ADMIN";
}

