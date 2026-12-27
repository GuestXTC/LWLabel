import { createHash, timingSafeEqual } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ToolError } from "@lwlabel/headless";
import type { Db } from "./db.js";
import { verifyApiToken } from "./apiTokens.js";
import { hasPermission, isServerRole, permissionsForRole, type Permission, type ServerRole } from "./permissions.js";
import { SESSION_COOKIE, verifySession, type SsoConfig } from "./sso.js";

export type { ServerRole } from "./permissions.js";
export type { Permission } from "./permissions.js";
export { ALL_PERMISSIONS, ROLE_PERMISSIONS, permissionsForRole } from "./permissions.js";

/** Hono env shared by the server app and its auth middleware. */
export interface ServerEnv {
  Variables: {
    role: ServerRole;
    permissions: string[];
    actor: string;
    tokenId: string | null;
    sessionId: string | null;
    authProvider: string | null;
  };
}

/** Every error on the wire, whichever layer raised it. */
export const toolError = (message: string): ToolError => ({ ok: false, errors: [message] });

const digest = (token: string) => createHash("sha256").update(token).digest();

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface AuthOptions {
  /** Enables server-issued API tokens (hashed, scoped, expiring, revocable). */
  db?: Db;
  /** Optional static bearer token per role, e.g. separate designer/reviewer
   *  tokens for dual-control workflows. */
  roleTokens?: Partial<Record<ServerRole, string>>;
  /** Failed bearer attempts allowed per caller IP/window before 429. */
  maxFailures?: number;
  failureWindowMs?: number;
  /** Enterprise SSO configuration; `disableLocalAuth` turns off static tokens. */
  sso?: SsoConfig;
}

export interface AuthFailureLimiter {
  /** Returns seconds to wait when the caller is currently locked out. */
  retryAfter(key: string): number;
  fail(key: string): void;
  reset(key?: string): void;
}

/** In-memory sliding-window limiter for invalid bearer attempts. */
export function createFailureLimiter(maxFailures: number, windowMs: number): AuthFailureLimiter {
  const failures = new Map<string, number[]>();
  return {
    retryAfter(key) {
      const now = Date.now();
      const recent = (failures.get(key) ?? []).filter((ts) => now - ts < windowMs);
      if (recent.length === 0) failures.delete(key);
      else failures.set(key, recent);
      if (recent.length < maxFailures) return 0;
      const first = recent[0] ?? now;
      return Math.max(1, Math.ceil((first + windowMs - now) / 1000));
    },
    fail(key) {
      const now = Date.now();
      const recent = (failures.get(key) ?? []).filter((ts) => now - ts < windowMs);
      recent.push(now);
      failures.set(key, recent);
      if (failures.size > 10_000) {
        for (const [k, list] of failures) {
          if (list.length === 0 || now - (list.at(-1) ?? now) >= windowMs) failures.delete(k);
        }
      }
    },
    reset(key) {
      if (key === undefined) failures.clear();
      else failures.delete(key);
    },
  };
}

/**
 * Bearer gate for every route registered after it.
 * - primary token: admin (legacy, full access);
 * - optional read-only token: viewer (GET/HEAD/OPTIONS only);
 * - optional role tokens: least-privilege roles for dual-control workflows;
 * - database API tokens: hashed at rest, narrowed scopes, expiry and revocation.
 * Repeated invalid attempts from one caller are rate limited (429).
 */
export function requireToken(expected: string, readonlyToken?: string, options: AuthOptions = {}): MiddlewareHandler<ServerEnv> {
  interface StaticToken {
    role: ServerRole;
    digest: Buffer;
  }
  const staticTokens: StaticToken[] = [];
  if (!options.sso?.disableLocalAuth) {
    staticTokens.push({ role: "admin", digest: digest(expected) });
    if (readonlyToken) staticTokens.push({ role: "viewer", digest: digest(readonlyToken) });
    for (const [role, value] of Object.entries(options.roleTokens ?? {})) {
      if (!value || !isServerRole(role)) continue;
      staticTokens.push({ role, digest: digest(value) });
    }
  }
  const limiter = createFailureLimiter(options.maxFailures ?? 100, options.failureWindowMs ?? 60_000);
  const callerKey = (c: Context<ServerEnv>) =>
    (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || c.req.header("x-real-ip") || "local";

  return async (c, next) => {
    const caller = callerKey(c);
    const wait = limiter.retryAfter(caller);
    if (wait > 0) {
      c.header("Retry-After", String(wait));
      return c.json(toolError("too many failed authentication attempts; try again later"), 429);
    }
    const match = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "");
    const cookieMatch = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`).exec(c.req.header("cookie") ?? "");
    let cookieToken = cookieMatch?.[1] ?? "";
    try {
      cookieToken = decodeURIComponent(cookieToken);
    } catch {
      // keep raw cookie value
    }
    const raw = ((match?.[1] ?? cookieToken) || "").trim();
    if (!raw) {
      c.header("WWW-Authenticate", "Bearer");
      limiter.fail(caller);
      return c.json(toolError("missing or invalid bearer token"), 401);
    }
    const provided = digest(raw);
    let role: ServerRole | null = null;
    let permissions: string[] | undefined;
    let actor = "";
    let tokenId: string | null = null;
    let sessionId: string | null = null;
    let authProvider: string | null = null;
    for (const candidate of staticTokens) {
      if (timingSafeEqual(provided, candidate.digest)) {
        role = candidate.role;
        actor = candidate.role;
        authProvider = "local";
        break;
      }
    }
    if (!role && options.db) {
      const verified = verifyApiToken(options.db, raw);
      if (verified) {
        role = verified.role;
        permissions = verified.permissions;
        actor = verified.name;
        tokenId = verified.id;
        authProvider = "api-token";
      }
    }
    if (!role && options.db) {
      const verifiedSession = verifySession(options.db, raw);
      if (verifiedSession) {
        role = verifiedSession.session.role;
        actor = verifiedSession.session.actor;
        sessionId = verifiedSession.session.id;
        authProvider = verifiedSession.session.provider;
      }
    }
    if (!role) {
      limiter.fail(caller);
      c.header("WWW-Authenticate", "Bearer");
      return c.json(toolError("missing or invalid bearer token"), 401);
    }
    limiter.reset(caller);
    if (role === "viewer" && !READ_METHODS.has(c.req.method.toUpperCase())) {
      return c.json(toolError("read-only token cannot modify data"), 403);
    }
    c.set("role", role);
    c.set("permissions", permissions ?? permissionsForRole(role));
    c.set("actor", actor);
    c.set("tokenId", tokenId);
    c.set("sessionId", sessionId);
    c.set("authProvider", authProvider);
    await next();
  };
}

export function authCan(
  c: Context<ServerEnv>,
  permission: Permission,
): boolean {
  const role = c.get("role");
  return hasPermission(role, c.get("permissions"), permission);
}

/** Throws the standard 403 body through Hono's HTTPException handler. */
export function requirePermission(c: Context<ServerEnv>, permission: Permission): void {
  if (!authCan(c, permission)) {
    throw new HTTPException(403, { message: `permission "${permission}" is required` });
  }
}

/** Operator/author supplied by the request body when present, otherwise the
 *  authenticated token actor. */
export function requestActor(c: Context<ServerEnv>, supplied?: string | null): string {
  const trimmed = supplied?.trim();
  return trimmed ? trimmed : c.get("actor");
}