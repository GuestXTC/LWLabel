import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Db } from "./db.js";
import { ALL_PERMISSIONS, isServerRole, resolveGrantedPermissions, type ServerRole } from "./permissions.js";

export interface ApiTokenRecord {
  id: string;
  name: string;
  role: ServerRole;
  /** Effective permissions: role defaults narrowed by the token's scopes. */
  permissions: string[];
  prefix: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy: string;
}

export interface ApiTokenCreated {
  token: string;
  record: ApiTokenRecord;
}

export class ApiTokenError extends Error {
  readonly code: "not_found" | "conflict" | "invalid";

  constructor(code: "not_found" | "conflict" | "invalid", message: string) {
    super(message);
    this.name = "ApiTokenError";
    this.code = code;
  }
}

interface TokenRow {
  id: string;
  name: string;
  role: string;
  scopes: string;
  token_hash: string;
  prefix: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
  created_by: string;
}

const COLUMNS = "id, name, role, scopes, token_hash, prefix, expires_at, revoked_at, last_used_at, created_at, created_by";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function parseScopes(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

function asRecord(row: TokenRow): ApiTokenRecord {
  const role = isServerRole(row.role) ? row.role : "viewer";
  const scopes = parseScopes(row.scopes);
  return {
    id: row.id,
    name: row.name,
    role,
    permissions: resolveGrantedPermissions(role, scopes),
    prefix: row.prefix,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}

function normalizeScopes(role: ServerRole, scopes: readonly string[] | undefined): string[] {
  const base = resolveGrantedPermissions(role, scopes && scopes.length > 0 ? scopes : ["*"]);
  if (!scopes || scopes.length === 0 || scopes.includes("*")) return ["*"];
  for (const scope of scopes) {
    if (!(ALL_PERMISSIONS as readonly string[]).includes(scope)) {
      throw new ApiTokenError("invalid", `unknown scope "${scope}"`);
    }
  }
  // Store the explicit requested scopes; capabilities above the role ceiling
  // are dropped on every request by resolveGrantedPermissions.
  void base;
  return [...new Set(scopes)];
}

function normalizeExpiry(expiresAt: string | null | undefined): string | null {
  if (expiresAt === undefined || expiresAt === null || expiresAt === "") return null;
  const time = Date.parse(expiresAt);
  if (!Number.isFinite(time)) throw new ApiTokenError("invalid", "expiresAt must be an ISO date or null");
  if (time <= Date.now()) throw new ApiTokenError("invalid", "expiresAt must be in the future");
  return new Date(time).toISOString();
}

function mintToken(prefix: string): string {
  return `${prefix}_${randomBytes(24).toString("base64url")}`;
}

export interface NewApiTokenInput {
  name: string;
  role: ServerRole;
  scopes?: string[];
  expiresAt?: string | null;
  createdBy: string;
}

export function createApiToken(db: Db, input: NewApiTokenInput): ApiTokenCreated {
  const name = input.name.trim();
  if (!name) throw new ApiTokenError("invalid", "name must not be empty");
  if (!isServerRole(input.role)) throw new ApiTokenError("invalid", "unknown role");
  const scopes = normalizeScopes(input.role, input.scopes);
  const expiresAt = normalizeExpiry(input.expiresAt);
  const id = randomUUID();
  const prefix = `lwlab_${input.role.slice(0, 3)}`;
  const token = mintToken(prefix);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO api_tokens (id, name, role, scopes, token_hash, prefix, expires_at, revoked_at, last_used_at, created_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
  ).run(id, name.slice(0, 120), input.role, JSON.stringify(scopes), hashToken(token), prefix, expiresAt, now, input.createdBy.slice(0, 120));
  const record = apiTokenById(db, id);
  if (!record) throw new ApiTokenError("not_found", "token disappeared after creation");
  return { token, record };
}

export function listApiTokens(db: Db): ApiTokenRecord[] {
  return (db.prepare(`SELECT ${COLUMNS} FROM api_tokens ORDER BY created_at DESC, id`).all() as unknown as TokenRow[]).map(asRecord);
}

export function apiTokenById(db: Db, id: string): ApiTokenRecord | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM api_tokens WHERE id = ?`).get(id) as TokenRow | undefined;
  return row ? asRecord(row) : null;
}

export function rotateApiToken(db: Db, id: string, expiresAt?: string | null): ApiTokenCreated {
  const row = db.prepare(`SELECT ${COLUMNS} FROM api_tokens WHERE id = ?`).get(id) as TokenRow | undefined;
  if (!row) throw new ApiTokenError("not_found", `no API token with id ${id}`);
  if (row.revoked_at) throw new ApiTokenError("conflict", "a revoked API token cannot be rotated");
  const expiry = expiresAt === undefined ? row.expires_at : normalizeExpiry(expiresAt);
  const token = mintToken(row.prefix);
  db.prepare(
    `UPDATE api_tokens SET token_hash = ?, expires_at = ?, last_used_at = NULL WHERE id = ?`,
  ).run(hashToken(token), expiry, id);
  const record = apiTokenById(db, id);
  if (!record) throw new ApiTokenError("not_found", `no API token with id ${id}`);
  return { token, record };
}

export function revokeApiToken(db: Db, id: string): ApiTokenRecord {
  const row = db.prepare(`SELECT ${COLUMNS} FROM api_tokens WHERE id = ?`).get(id) as TokenRow | undefined;
  if (!row) throw new ApiTokenError("not_found", `no API token with id ${id}`);
  if (!row.revoked_at) {
    db.prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ?").run(new Date().toISOString(), id);
  }
  const record = apiTokenById(db, id);
  if (!record) throw new ApiTokenError("not_found", `no API token with id ${id}`);
  return record;
}

export interface VerifiedApiToken {
  id: string;
  name: string;
  role: ServerRole;
  permissions: string[];
}

/** Resolves a presented bearer token to an active row. Expired and revoked
 *  tokens are rejected, and the last-used stamp is best-effort. */
export function verifyApiToken(db: Db, token: string): VerifiedApiToken | null {
  const row = db
    .prepare(`SELECT ${COLUMNS} FROM api_tokens WHERE token_hash = ?`)
    .get(hashToken(token)) as TokenRow | undefined;
  if (!row || row.revoked_at) return null;
  if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) return null;
  if (!isServerRole(row.role)) return null;
  const permissions = resolveGrantedPermissions(row.role, parseScopes(row.scopes));
  try {
    db.prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
  } catch {
    // best-effort: a read-only database must not break authentication
  }
  return { id: row.id, name: row.name, role: row.role, permissions };
}