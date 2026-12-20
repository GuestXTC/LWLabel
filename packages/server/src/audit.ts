import type { Db } from "./db.js";
import type { ServerRole } from "./auth.js";

/** One server-side write, kept so a team can answer "who changed what". */
export interface AuditEntry {
  id: number;
  ts: string;
  role: ServerRole;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: string | null;
}

export interface AuditInput {
  role: ServerRole;
  /** Operator / author supplied by the caller; falls back to the token role. */
  actor?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  detail?: string | null;
}

export interface AuditFilter {
  limit?: number;
  action?: string;
  targetType?: string;
  targetId?: string;
}

const COLUMNS = "id, ts, role, actor, action, target_type, target_id, detail";

interface AuditRow {
  id: number;
  ts: string;
  role: ServerRole;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: string | null;
}

const asEntry = (row: AuditRow): AuditEntry => ({
  id: row.id,
  ts: row.ts,
  role: row.role,
  actor: row.actor,
  action: row.action,
  targetType: row.target_type,
  targetId: row.target_id,
  detail: row.detail,
});

export function recordAudit(db: Db, input: AuditInput): void {
  const actor = input.actor?.trim() || input.role;
  db.prepare(
    `INSERT INTO audit_log (ts, role, actor, action, target_type, target_id, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    new Date().toISOString(),
    input.role,
    actor.slice(0, 120),
    input.action,
    input.targetType,
    input.targetId ?? null,
    input.detail ?? null,
  );
}

export function listAudit(db: Db, filter: AuditFilter = {}): { entries: AuditEntry[]; total: number } {
  const where: string[] = [];
  const args: string[] = [];
  if (filter.action) {
    where.push("action = ?");
    args.push(filter.action);
  }
  if (filter.targetType) {
    where.push("target_type = ?");
    args.push(filter.targetType);
  }
  if (filter.targetId) {
    where.push("target_id = ?");
    args.push(filter.targetId);
  }
  const clause = where.length > 0 ? ` WHERE ${where.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM audit_log${clause}`).get(...args) as { n: number }).n;
  const limit = Math.min(200, Math.max(1, Math.trunc(filter.limit ?? 50)));
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM audit_log${clause} ORDER BY id DESC LIMIT ?`)
    .all(...args, limit) as unknown as AuditRow[];
  return { total, entries: rows.map(asEntry) };
}