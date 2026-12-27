/** Roles understood by the LWLabel server. `viewer` is kept as the legacy
 *  read-only role; `auditor` has the same read scope plus compliance exports. */
export type ServerRole = "admin" | "viewer" | "designer" | "reviewer" | "operator" | "auditor";

export type Permission =
  | "template:read"
  | "template:write"
  | "template:review"
  | "template:publish"
  | "template:rollback"
  | "print:read"
  | "print:run"
  | "audit:read"
  | "audit:sign"
  | "acl:manage"
  | "token:manage"
  | "governance:manage";

export const ALL_PERMISSIONS: readonly Permission[] = [
  "template:read",
  "template:write",
  "template:review",
  "template:publish",
  "template:rollback",
  "print:read",
  "print:run",
  "audit:read",
  "audit:sign",
  "acl:manage",
  "token:manage",
  "governance:manage",
];

/** Base capabilities per role. API tokens may narrow these, never widen them. */
export const ROLE_PERMISSIONS: Record<ServerRole, readonly Permission[]> = {
  admin: ALL_PERMISSIONS,
  viewer: ["template:read", "print:read"],
  designer: ["template:read", "template:write", "template:rollback"],
  reviewer: ["template:read", "template:review", "template:publish", "print:read", "audit:read", "audit:sign"],
  operator: ["template:read", "print:read", "print:run"],
  auditor: ["template:read", "print:read", "audit:read"],
};

export const SERVER_ROLES: readonly ServerRole[] = ["admin", "viewer", "designer", "reviewer", "operator", "auditor"];

export function isServerRole(value: unknown): value is ServerRole {
  return typeof value === "string" && (SERVER_ROLES as readonly string[]).includes(value);
}

export function permissionsForRole(role: ServerRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function resolveGrantedPermissions(role: ServerRole, scopes?: readonly string[] | null): Permission[] {
  const base = ROLE_PERMISSIONS[role];
  if (!scopes || scopes.length === 0 || scopes.includes("*")) return [...base];
  const wanted = new Set(scopes);
  return base.filter((permission) => wanted.has(permission));
}

export function hasPermission(role: ServerRole, permissions: readonly string[] | undefined, permission: Permission): boolean {
  if (role === "admin") return true;
  const granted = permissions ?? ROLE_PERMISSIONS[role];
  return granted.includes(permission);
}