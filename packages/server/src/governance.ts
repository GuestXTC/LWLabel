import type { Db } from "./db.js";
import type { ServerRole } from "./permissions.js";

export class GovernanceError extends Error {
  readonly code: "not_found" | "conflict" | "invalid";

  constructor(code: "not_found" | "conflict" | "invalid", message: string) {
    super(message);
    this.name = "GovernanceError";
    this.code = code;
  }
}

export type AclResourceType = "folder" | "template";
export type AclPermission = "read" | "write" | "review";

export interface AclRule {
  id: number;
  resourceType: AclResourceType;
  resourceId: string;
  principal: string;
  permission: AclPermission;
  createdAt: string;
}

interface AclRow {
  id: number;
  resource_type: string;
  resource_id: string;
  principal: string;
  permission: string;
  created_at: string;
}

const asAcl = (row: AclRow): AclRule => ({
  id: row.id,
  resourceType: row.resource_type as AclResourceType,
  resourceId: row.resource_id,
  principal: row.principal,
  permission: row.permission as AclPermission,
  createdAt: row.created_at,
});

/** Normalises `/sales/2026` style folders; root stays `/`. */
export function normalizeFolder(folder: string): string {
  const trimmed = folder.trim();
  if (!trimmed || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}`;
}

function folderAncestors(folder: string): string[] {
  const normalized = normalizeFolder(folder);
  if (normalized === "/") return ["/"];
  const parts = normalized.slice(1).split("/");
  const out = ["/"];
  for (let i = 0; i < parts.length; i++) out.push(`/${parts.slice(0, i + 1).join("/")}`);
  return out;
}

export function listAclRules(db: Db): AclRule[] {
  return (db.prepare(
    "SELECT id, resource_type, resource_id, principal, permission, created_at FROM acl_rules ORDER BY id",
  ).all() as unknown as AclRow[]).map(asAcl);
}

export interface AddAclInput {
  resourceType: AclResourceType;
  resourceId: string;
  principal: string;
  permission: AclPermission;
}

export function addAclRule(db: Db, input: AddAclInput): AclRule {
  const resourceId = input.resourceType === "folder" ? normalizeFolder(input.resourceId) : input.resourceId.trim();
  const principal = input.principal.trim();
  if (!resourceId) throw new GovernanceError("invalid", "resourceId must not be empty");
  if (!/^(role|user):.+/.test(principal)) {
    throw new GovernanceError("invalid", "principal must be role:<role> or user:<name>");
  }
  if (input.resourceType === "folder" && !resourceId.startsWith("/")) {
    throw new GovernanceError("invalid", "folder resources start with /");
  }
  db.prepare(
    `INSERT INTO acl_rules (resource_type, resource_id, principal, permission, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(resource_type, resource_id, principal, permission) DO UPDATE SET created_at = created_at`,
  ).run(input.resourceType, resourceId, principal, input.permission, new Date().toISOString());
  const row = db.prepare(
    "SELECT id, resource_type, resource_id, principal, permission, created_at FROM acl_rules WHERE resource_type = ? AND resource_id = ? AND principal = ? AND permission = ?",
  ).get(input.resourceType, resourceId, principal, input.permission) as AclRow | undefined;
  if (!row) throw new GovernanceError("not_found", "ACL rule was not stored");
  return asAcl(row);
}

export function removeAclRule(db: Db, id: number): boolean {
  const result = db.prepare("DELETE FROM acl_rules WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export interface AclSubject {
  role: ServerRole;
  actor?: string | null;
}

/** Explicit rules are opt-in allow lists per resource tree: when a resource
 *  has any rules for the requested action, a matching role/user principal is
 *  required. Admin bypasses folder lists. */
export function aclAllows(
  db: Db,
  subject: AclSubject,
  resource: { templateId?: string; folder?: string },
  permission: AclPermission,
): boolean {
  if (subject.role === "admin") return true;
  const clauses: string[] = [];
  const args: string[] = [permission];
  if (resource.templateId) {
    clauses.push("(resource_type = 'template' AND resource_id = ?)");
    args.push(resource.templateId);
  }
  if (resource.folder !== undefined) {
    const folders = folderAncestors(resource.folder);
    clauses.push(`(resource_type = 'folder' AND resource_id IN (${folders.map(() => "?").join(",")}))`);
    args.push(...folders);
  }
  if (clauses.length === 0) return true;
  const rows = db.prepare(
    `SELECT principal FROM acl_rules WHERE permission = ? AND (${clauses.join(" OR ")})`,
  ).all(...args) as { principal: string }[];
  if (rows.length === 0) return true;
  const actor = subject.actor?.trim();
  const principals = new Set(rows.map((row) => row.principal));
  if (principals.has(`role:${subject.role}`)) return true;
  if (actor && principals.has(`user:${actor}`)) return true;
  return false;
}

export interface TemplateLock {
  templateId: string;
  holder: string;
  note: string | null;
  createdAt: string;
}

interface LockRow {
  template_id: string;
  holder: string;
  note: string | null;
  created_at: string;
}

const asLock = (row: LockRow): TemplateLock => ({
  templateId: row.template_id,
  holder: row.holder,
  note: row.note,
  createdAt: row.created_at,
});

export function getTemplateLock(db: Db, templateId: string): TemplateLock | null {
  const row = db.prepare(
    "SELECT template_id, holder, note, created_at FROM template_locks WHERE template_id = ?",
  ).get(templateId) as LockRow | undefined;
  return row ? asLock(row) : null;
}

export function checkoutTemplate(db: Db, templateId: string, holder: string, note?: string | null): TemplateLock {
  const actor = holder.trim();
  if (!actor) throw new GovernanceError("invalid", "holder must not be empty");
  const existing = getTemplateLock(db, templateId);
  if (existing && existing.holder !== actor) {
    throw new GovernanceError("conflict", `template is checked out by ${existing.holder}`);
  }
  if (!existing) {
    db.prepare("INSERT INTO template_locks (template_id, holder, note, created_at) VALUES (?, ?, ?, ?)").run(
      templateId,
      actor,
      note?.trim() || null,
      new Date().toISOString(),
    );
  } else if (note !== undefined) {
    db.prepare("UPDATE template_locks SET note = ? WHERE template_id = ?").run(note?.trim() || null, templateId);
  }
  const stored = getTemplateLock(db, templateId);
  if (!stored) throw new GovernanceError("not_found", "checkout lock was not stored");
  return stored;
}

export function checkinTemplate(db: Db, templateId: string, holder: string, force = false): boolean {
  const actor = holder.trim();
  const existing = getTemplateLock(db, templateId);
  if (!existing) return false;
  if (!force && existing.holder !== actor) {
    throw new GovernanceError("conflict", `template is checked out by ${existing.holder}`);
  }
  db.prepare("DELETE FROM template_locks WHERE template_id = ?").run(templateId);
  return true;
}

/** Blocks edits while another actor holds the checkout lock. No lock means
 *  legacy optimistic editing stays available. */
export function ensureNotLockedByOther(db: Db, templateId: string, actor?: string | null): void {
  const lock = getTemplateLock(db, templateId);
  if (!lock) return;
  const trimmed = actor?.trim();
  if (!trimmed || trimmed !== lock.holder) {
    throw new GovernanceError("conflict", `template is checked out by ${lock.holder}`);
  }
}

export interface GovernanceNotification {
  id: number;
  ts: string;
  actor: string;
  role: string;
  event: string;
  templateId: string | null;
  version: number | null;
  detail: string;
}

interface NotificationRow {
  id: number;
  ts: string;
  actor: string;
  role: string;
  event: string;
  template_id: string | null;
  version: number | null;
  detail: string;
}

export function addGovernanceNotification(
  db: Db,
  input: { actor: string; role: string; event: string; templateId?: string | null; version?: number | null; detail: string },
): GovernanceNotification {
  const result = db.prepare(
    `INSERT INTO governance_notifications (ts, actor, role, event, template_id, version, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(new Date().toISOString(), input.actor, input.role, input.event, input.templateId ?? null, input.version ?? null, input.detail);
  const row = db.prepare(
    "SELECT id, ts, actor, role, event, template_id, version, detail FROM governance_notifications WHERE id = ?",
  ).get(Number(result.lastInsertRowid)) as unknown as NotificationRow;
  return {
    id: row.id,
    ts: row.ts,
    actor: row.actor,
    role: row.role,
    event: row.event,
    templateId: row.template_id,
    version: row.version,
    detail: row.detail,
  };
}

export function listGovernanceNotifications(db: Db, filter: { templateId?: string; limit?: number } = {}): GovernanceNotification[] {
  const limit = Math.min(200, Math.max(1, Math.trunc(filter.limit ?? 50)));
  const rows = filter.templateId
    ? (db.prepare(
        "SELECT id, ts, actor, role, event, template_id, version, detail FROM governance_notifications WHERE template_id = ? ORDER BY id DESC LIMIT ?",
      ).all(filter.templateId, limit) as unknown as NotificationRow[])
    : (db.prepare(
        "SELECT id, ts, actor, role, event, template_id, version, detail FROM governance_notifications ORDER BY id DESC LIMIT ?",
      ).all(limit) as unknown as NotificationRow[]);
  return rows.map((row) => ({
    id: row.id,
    ts: row.ts,
    actor: row.actor,
    role: row.role,
    event: row.event,
    templateId: row.template_id,
    version: row.version,
    detail: row.detail,
  }));
}

export type TemplateReviewAction = "submit" | "approve" | "reject";

export interface TemplateReviewRecord {
  id: number;
  templateId: string;
  version: number;
  action: TemplateReviewAction;
  actor: string;
  role: string;
  note: string | null;
  createdAt: string;
}

interface ReviewRow {
  id: number;
  template_id: string;
  version: number;
  action: string;
  actor: string;
  role: string;
  note: string | null;
  created_at: string;
}

const asReview = (row: ReviewRow): TemplateReviewRecord => ({
  id: row.id,
  templateId: row.template_id,
  version: row.version,
  action: row.action as TemplateReviewAction,
  actor: row.actor,
  role: row.role,
  note: row.note,
  createdAt: row.created_at,
});

export function recordTemplateReview(
  db: Db,
  input: { templateId: string; version: number; action: TemplateReviewAction; actor: string; role: string; note?: string | null },
): TemplateReviewRecord {
  const result = db.prepare(
    `INSERT INTO template_reviews (template_id, version, action, actor, role, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(input.templateId, input.version, input.action, input.actor, input.role, input.note?.trim() || null, new Date().toISOString());
  const row = db.prepare(
    "SELECT id, template_id, version, action, actor, role, note, created_at FROM template_reviews WHERE id = ?",
  ).get(Number(result.lastInsertRowid)) as unknown as ReviewRow;
  return asReview(row);
}

export function listTemplateReviews(db: Db, templateId: string): TemplateReviewRecord[] {
  return (db.prepare(
    "SELECT id, template_id, version, action, actor, role, note, created_at FROM template_reviews WHERE template_id = ? ORDER BY id DESC",
  ).all(templateId) as unknown as ReviewRow[]).map(asReview);
}

export type DeployEnvironment = "dev" | "qa" | "prod";

export interface TemplateEnvironment {
  templateId: string;
  environment: DeployEnvironment;
  version: number;
  promotedBy: string;
  promotedAt: string;
}

interface EnvRow {
  template_id: string;
  env: string;
  version: number;
  promoted_by: string;
  promoted_at: string;
}

const asEnv = (row: EnvRow): TemplateEnvironment => ({
  templateId: row.template_id,
  environment: row.env as DeployEnvironment,
  version: row.version,
  promotedBy: row.promoted_by,
  promotedAt: row.promoted_at,
});

export function listTemplateEnvironments(db: Db, templateId: string): TemplateEnvironment[] {
  return (db.prepare(
    "SELECT template_id, env, version, promoted_by, promoted_at FROM template_environments WHERE template_id = ? ORDER BY env",
  ).all(templateId) as unknown as EnvRow[]).map(asEnv);
}

/** Promotes an explicit version through dev → qa → prod. Production needs an
 *  approved template and the same version already promoted to QA. */
export function promoteTemplate(
  db: Db,
  templateId: string,
  input: { environment: DeployEnvironment; version: number; actor: string },
): TemplateEnvironment {
  if (!Number.isInteger(input.version) || input.version < 1) {
    throw new GovernanceError("invalid", "version must be a positive integer");
  }
  const template = db.prepare("SELECT status, current_ver FROM templates WHERE id = ?").get(templateId) as
    | { status: string; current_ver: number }
    | undefined;
  if (!template) throw new GovernanceError("not_found", `no template with id ${templateId}`);
  if (template.status === "archived") throw new GovernanceError("conflict", "archived templates cannot be promoted");
  const versionExists = db.prepare("SELECT 1 AS ok FROM template_versions WHERE template_id = ? AND version = ?").get(templateId, input.version);
  if (!versionExists) throw new GovernanceError("not_found", `template ${templateId} has no version ${input.version}`);
  const existing = listTemplateEnvironments(db, templateId);
  const byEnv = new Map(existing.map((row) => [row.environment, row]));
  if (input.environment === "qa") {
    const dev = byEnv.get("dev");
    if (dev && dev.version !== input.version && input.version < dev.version) {
      throw new GovernanceError("conflict", "QA version cannot be older than the promoted dev version");
    }
  }
  if (input.environment === "prod") {
    if (template.status !== "approved") {
      throw new GovernanceError("conflict", "only an approved template can be promoted to production");
    }
    if (input.version !== template.current_ver) {
      throw new GovernanceError("conflict", "production promotion must target the current approved version");
    }
    const qa = byEnv.get("qa");
    if (!qa || qa.version !== input.version) {
      throw new GovernanceError("conflict", `version ${input.version} must be promoted to QA before production`);
    }
  }
  const promotedAt = new Date().toISOString();
  const actor = input.actor.trim() || "system";
  db.prepare(
    `INSERT INTO template_environments (template_id, env, version, promoted_by, promoted_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(template_id, env) DO UPDATE SET version = excluded.version, promoted_by = excluded.promoted_by, promoted_at = excluded.promoted_at`,
  ).run(templateId, input.environment, input.version, actor, promotedAt);
  const row = db.prepare(
    "SELECT template_id, env, version, promoted_by, promoted_at FROM template_environments WHERE template_id = ? AND env = ?",
  ).get(templateId, input.environment) as unknown as EnvRow;
  return asEnv(row);
}