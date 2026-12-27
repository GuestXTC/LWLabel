import { createHash } from "node:crypto";
import type { Db } from "./db.js";
import type { ServerRole } from "./auth.js";

export const AUDIT_GENESIS = "0".repeat(64);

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
  /** Hash of the previous chained entry (or genesis / retention anchor). */
  prevHash: string | null;
  /** SHA-256 over prevHash + canonical entry fields; null on legacy rows. */
  hash: string | null;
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
  /** ISO timestamps; inclusive on both ends. */
  from?: string;
  to?: string;
}

const COLUMNS = "id, ts, role, actor, action, target_type, target_id, detail, prev_hash, hash";

interface AuditRow {
  id: number;
  ts: string;
  role: ServerRole;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: string | null;
  prev_hash: string | null;
  hash: string | null;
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
  prevHash: row.prev_hash,
  hash: row.hash,
});

const digestParts = (prevHash: string, fields: readonly (string | null)[]) =>
  createHash("sha256")
    .update(prevHash)
    .update("\u001f")
    .update(JSON.stringify(fields))
    .digest("hex");

export function computeAuditHash(
  prevHash: string,
  entry: { ts: string; role: string; actor: string; action: string; targetType: string; targetId: string | null; detail: string | null },
): string {
  return digestParts(prevHash, [entry.ts, entry.role, entry.actor, entry.action, entry.targetType, entry.targetId, entry.detail]);
}

/** Appends one audit row, chaining its SHA-256 hash to the newest hash. */
export function recordAudit(db: Db, input: AuditInput): void {
  const last = db.prepare("SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1").get() as { hash: string | null } | undefined;
  const prevHash = last?.hash ?? AUDIT_GENESIS;
  const actor = input.actor?.trim() || input.role;
  const ts = new Date().toISOString();
  const targetType = input.targetType;
  const targetId = input.targetId ?? null;
  const detail = input.detail ?? null;
  const hash = computeAuditHash(prevHash, {
    ts,
    role: input.role,
    actor: actor.slice(0, 120),
    action: input.action,
    targetType,
    targetId,
    detail,
  });
  db.prepare(
    `INSERT INTO audit_log (ts, role, actor, action, target_type, target_id, detail, prev_hash, hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(ts, input.role, actor.slice(0, 120), input.action, targetType, targetId, detail, prevHash, hash);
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
  if (filter.from) {
    where.push("ts >= ?");
    args.push(filter.from);
  }
  if (filter.to) {
    where.push("ts <= ?");
    args.push(filter.to);
  }
  const clause = where.length > 0 ? ` WHERE ${where.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM audit_log${clause}`).get(...args) as { n: number }).n;
  const limit = Math.min(5000, Math.max(1, Math.trunc(filter.limit ?? 50)));
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM audit_log${clause} ORDER BY id DESC LIMIT ?`)
    .all(...args, limit) as unknown as AuditRow[];
  return { total, entries: rows.map(asEntry) };
}

export interface AuditChainVerification {
  ok: boolean;
  total: number;
  chained: number;
  legacy: number;
  lastHash: string | null;
  anchor: string | null;
  brokenAt: number | null;
  reason: string | null;
}

/** Walks the append-only log in insertion order and recomputes every hash.
 *  Legacy rows written before the chain existed are counted but not verified.
 *  After a retention purge the stored anchor ties the remaining chain to the
 *  deleted prefix. */
export function verifyAuditChain(db: Db): AuditChainVerification {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM audit_log ORDER BY id ASC`).all() as unknown as AuditRow[];
  const legacy = rows.filter((row) => row.hash === null || row.prev_hash === null).length;
  const chained = rows.filter((row) => row.hash !== null && row.prev_hash !== null);
  const state = db.prepare("SELECT audit_anchor_hash FROM retention_state WHERE id = 1").get() as
    | { audit_anchor_hash: string | null }
    | undefined;
  const storedAnchor = state?.audit_anchor_hash ?? null;
  if (chained.length === 0) {
    return { ok: true, total: rows.length, chained: 0, legacy, lastHash: null, anchor: storedAnchor, brokenAt: null, reason: null };
  }
  let expectedPrev = storedAnchor ?? AUDIT_GENESIS;
  let lastHash: string | null = null;
  for (const row of chained) {
    if (row.prev_hash !== expectedPrev) {
      return {
        ok: false,
        total: rows.length,
        chained: chained.length,
        legacy,
        lastHash,
        anchor: storedAnchor,
        brokenAt: row.id,
        reason: "previous hash does not match the chain",
      };
    }
    const expected = computeAuditHash(row.prev_hash, {
      ts: row.ts,
      role: row.role,
      actor: row.actor,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail: row.detail,
    });
    if (expected !== row.hash) {
      return {
        ok: false,
        total: rows.length,
        chained: chained.length,
        legacy,
        lastHash,
        anchor: storedAnchor,
        brokenAt: row.id,
        reason: "entry hash does not match its content",
      };
    }
    expectedPrev = row.hash;
    lastHash = row.hash;
  }
  return { ok: true, total: rows.length, chained: chained.length, legacy, lastHash, anchor: storedAnchor, brokenAt: null, reason: null };
}

/** Deletes audit rows older than the cutoff and anchors the surviving chain to
 *  the removed prefix so verification still succeeds. Returns deleted count. */
export function pruneAuditBefore(db: Db, cutoffIso: string): number {
  const doomed = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE ts < ?").get(cutoffIso) as { n: number };
  if (doomed.n === 0) return 0;
  const survivor = db.prepare("SELECT prev_hash FROM audit_log WHERE ts >= ? ORDER BY id ASC LIMIT 1").get(cutoffIso) as
    | { prev_hash: string | null }
    | undefined;
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM audit_log WHERE ts < ?").run(cutoffIso);
    const anchor = survivor?.prev_hash ?? null;
    db.prepare(
      `INSERT INTO retention_state (id, audit_anchor_hash, last_applied_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET audit_anchor_hash = excluded.audit_anchor_hash, last_applied_at = excluded.last_applied_at`,
    ).run(anchor, new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return doomed.n;
}