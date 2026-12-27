import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.js";
import { recordAudit, verifyAuditChain, pruneAuditBefore, AUDIT_GENESIS } from "./audit.js";
import { listAudit } from "./audit.js";
import { listJobs } from "./printJobs.js";
import type { ServerRole } from "./permissions.js";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const GENESIS = "0".repeat(64);

export class ComplianceError extends Error {
  readonly code: "not_found" | "conflict" | "invalid";

  constructor(code: "not_found" | "conflict" | "invalid", message: string) {
    super(message);
    this.name = "ComplianceError";
    this.code = code;
  }
}

export const SIGNATURE_MEANINGS = ["approved", "reviewed", "released", "printed", "exported", "acknowledged", "other"] as const;
export type SignatureMeaning = (typeof SIGNATURE_MEANINGS)[number];

export interface ElectronicSignature {
  id: number;
  ts: string;
  actor: string;
  role: ServerRole;
  meaning: SignatureMeaning;
  reason: string;
  targetType: string;
  targetId: string;
  targetHash: string;
  signatureHash: string;
}

interface SignatureRow {
  id: number;
  ts: string;
  actor: string;
  role: string;
  meaning: string;
  reason: string;
  target_type: string;
  target_id: string;
  target_hash: string;
  signature_hash: string;
}

const SIG_COLUMNS = "id, ts, actor, role, meaning, reason, target_type, target_id, target_hash, signature_hash";

const asSignature = (row: SignatureRow): ElectronicSignature => ({
  id: row.id,
  ts: row.ts,
  actor: row.actor,
  role: row.role as ServerRole,
  meaning: row.meaning as SignatureMeaning,
  reason: row.reason,
  targetType: row.target_type,
  targetId: row.target_id,
  targetHash: row.target_hash,
  signatureHash: row.signature_hash,
});

const digestEqual = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a), "hex"), Buffer.from(sha256(b), "hex"));

/** Second confirmation for an electronic signature: the caller re-enters the
 *  current bearer token, or a dedicated signing password when configured. */
export function verifySignatureConfirmation(
  authorizationHeader: string | undefined,
  confirmation: string | undefined,
  signingPassword?: string,
): boolean {
  const given = confirmation?.trim() ?? "";
  if (!given) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader ?? "");
  const bearer = match?.[1]?.trim() ?? "";
  if (bearer && digestEqual(given, bearer)) return true;
  if (signingPassword && digestEqual(given, signingPassword)) return true;
  return false;
}

function resolveTargetHash(db: Db, targetType: string, targetId: string): string {
  if (targetType === "template") {
    const row = db
      .prepare(
        `SELECT v.sha256 AS sha256 FROM templates t
         JOIN template_versions v ON v.template_id = t.id AND v.version = t.current_ver
         WHERE t.id = ?`,
      )
      .get(targetId) as { sha256: string } | undefined;
    if (row) return row.sha256;
  }
  if (targetType === "print_job") {
    const row = db.prepare("SELECT payload_hash, payload FROM print_jobs WHERE id = ?").get(targetId) as
      | { payload_hash: string | null; payload: string }
      | undefined;
    if (row) return row.payload_hash ?? sha256(row.payload);
  }
  if (targetType === "audit") {
    const chain = verifyAuditChain(db);
    return chain.lastHash ?? AUDIT_GENESIS;
  }
  return sha256(targetId);
}

export interface RecordSignatureInput {
  actor: string;
  role: ServerRole;
  meaning: string;
  reason: string;
  targetType: string;
  targetId: string;
  targetHash?: string | null;
  tokenId?: string | null;
}

/** Records an evidence-only electronic signature (identity, meaning, reason,
 *  target content hash) and appends it to the hash-chained audit log. */
export function recordSignature(db: Db, input: RecordSignatureInput): ElectronicSignature {
  const meaning = input.meaning.trim();
  if (!(SIGNATURE_MEANINGS as readonly string[]).includes(meaning)) {
    throw new ComplianceError("invalid", `meaning must be one of: ${SIGNATURE_MEANINGS.join(", ")}`);
  }
  const reason = input.reason.trim();
  if (reason.length < 2) throw new ComplianceError("invalid", "a signing reason is required");
  const targetType = input.targetType.trim();
  const targetId = input.targetId.trim();
  if (!targetType || !targetId) throw new ComplianceError("invalid", "targetType and targetId are required");
  const actor = input.actor.trim();
  if (!actor) throw new ComplianceError("invalid", "signer identity is required");
  const targetHash = input.targetHash?.trim() || resolveTargetHash(db, targetType, targetId);
  const ts = new Date().toISOString();
  const previous = db.prepare("SELECT signature_hash FROM electronic_signatures ORDER BY id DESC LIMIT 1").get() as
    | { signature_hash: string }
    | undefined;
  const prevHash = previous?.signature_hash ?? GENESIS;
  const signatureHash = sha256(
    JSON.stringify([prevHash, ts, actor, input.role, meaning, reason, targetType, targetId, targetHash]),
  );
  const result = db
    .prepare(
      `INSERT INTO electronic_signatures (ts, actor, role, meaning, reason, target_type, target_id, target_hash, signature_hash, token_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(ts, actor, input.role, meaning, reason, targetType, targetId, targetHash, signatureHash, input.tokenId ?? null);
  recordAudit(db, {
    role: input.role,
    actor,
    action: "signature.record",
    targetType,
    targetId,
    detail: `${meaning}: ${reason}`,
  });
  const row = db.prepare(`SELECT ${SIG_COLUMNS} FROM electronic_signatures WHERE id = ?`).get(Number(result.lastInsertRowid)) as unknown as SignatureRow;
  return asSignature(row);
}

export interface SignatureFilter {
  from?: string;
  to?: string;
  targetType?: string;
  targetId?: string;
  limit?: number;
}

export function listSignatures(db: Db, filter: SignatureFilter = {}): ElectronicSignature[] {
  const where: string[] = [];
  const args: string[] = [];
  if (filter.from) {
    where.push("ts >= ?");
    args.push(filter.from);
  }
  if (filter.to) {
    where.push("ts <= ?");
    args.push(filter.to);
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
  const limit = Math.min(5000, Math.max(1, Math.trunc(filter.limit ?? 200)));
  const rows = db
    .prepare(`SELECT ${SIG_COLUMNS} FROM electronic_signatures${clause} ORDER BY id DESC LIMIT ?`)
    .all(...args, limit) as unknown as SignatureRow[];
  return rows.map(asSignature);
}

export interface RetentionSettings {
  auditDays: number;
  printDays: number;
  signatureDays: number;
  updatedAt: string;
  updatedBy: string;
}

export interface RetentionInput {
  auditDays: number;
  printDays: number;
  signatureDays: number;
  actor: string;
}

const DEFAULT_RETENTION: RetentionSettings = {
  auditDays: 2555,
  printDays: 730,
  signatureDays: 2555,
  updatedAt: "",
  updatedBy: "default",
};

export function getRetentionSettings(db: Db): RetentionSettings {
  const row = db.prepare("SELECT audit_days, print_days, signature_days, updated_at, updated_by FROM retention_settings WHERE id = 1").get() as
    | { audit_days: number; print_days: number; signature_days: number; updated_at: string; updated_by: string }
    | undefined;
  if (!row) return { ...DEFAULT_RETENTION };
  return {
    auditDays: row.audit_days,
    printDays: row.print_days,
    signatureDays: row.signature_days,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

function validateDays(name: string, value: number, minimum: number): number {
  if (!Number.isInteger(value) || value < minimum || value > 36500) {
    throw new ComplianceError("invalid", `${name} must be an integer between ${minimum} and 36500 days`);
  }
  return value;
}

export function setRetentionSettings(db: Db, input: RetentionInput): RetentionSettings {
  const auditDays = validateDays("auditDays", input.auditDays, 365);
  const printDays = validateDays("printDays", input.printDays, 30);
  const signatureDays = validateDays("signatureDays", input.signatureDays, 365);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO retention_settings (id, audit_days, print_days, signature_days, updated_at, updated_by)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET audit_days = excluded.audit_days, print_days = excluded.print_days,
       signature_days = excluded.signature_days, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  ).run(auditDays, printDays, signatureDays, now, input.actor);
  recordAudit(db, {
    role: "admin",
    actor: input.actor,
    action: "compliance.retention.update",
    targetType: "retention",
    targetId: "settings",
    detail: `audit=${auditDays}d print=${printDays}d signatures=${signatureDays}d`,
  });
  return getRetentionSettings(db);
}

export interface RetentionCounts {
  auditRows: number;
  printJobs: number;
  signatures: number;
}

export interface RetentionPreview extends RetentionCounts {
  settings: RetentionSettings;
  cutoffs: { audit: string; print: string; signatures: string };
}

const cutoffIso = (nowMs: number, days: number) => new Date(nowMs - days * 86_400_000).toISOString();

function countOlder(db: Db, table: "audit_log" | "print_jobs" | "electronic_signatures", column: string, cutoff: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} < ?`).get(cutoff) as { n: number };
  return row.n;
}

export function previewRetention(db: Db, nowMs = Date.now()): RetentionPreview {
  const settings = getRetentionSettings(db);
  const cutoffs = {
    audit: cutoffIso(nowMs, settings.auditDays),
    print: cutoffIso(nowMs, settings.printDays),
    signatures: cutoffIso(nowMs, settings.signatureDays),
  };
  return {
    settings,
    cutoffs,
    auditRows: countOlder(db, "audit_log", "ts", cutoffs.audit),
    printJobs: countOlder(db, "print_jobs", "created_at", cutoffs.print),
    signatures: countOlder(db, "electronic_signatures", "ts", cutoffs.signatures),
  };
}

/** Applies the retention policy. Audit pruning writes a chain anchor so the
 *  remaining hash chain still verifies. Returns deleted row counts. */
export function applyRetention(db: Db, actor: string, nowMs = Date.now()): RetentionCounts {
  const preview = previewRetention(db, nowMs);
  const auditRows = pruneAuditBefore(db, preview.cutoffs.audit);
  const printResult = db.prepare("DELETE FROM print_jobs WHERE created_at < ?").run(preview.cutoffs.print);
  const sigResult = db.prepare("DELETE FROM electronic_signatures WHERE ts < ?").run(preview.cutoffs.signatures);
  const counts: RetentionCounts = {
    auditRows,
    printJobs: Number(printResult.changes),
    signatures: Number(sigResult.changes),
  };
  db.prepare(
    `INSERT INTO retention_state (id, audit_anchor_hash, last_applied_at) VALUES (1, (SELECT audit_anchor_hash FROM retention_state WHERE id = 1), ?)
     ON CONFLICT(id) DO UPDATE SET last_applied_at = excluded.last_applied_at`,
  ).run(new Date().toISOString());
  recordAudit(db, {
    role: "admin",
    actor,
    action: "compliance.retention.apply",
    targetType: "retention",
    targetId: "apply",
    detail: `audit=${counts.auditRows} printJobs=${counts.printJobs} signatures=${counts.signatures}`,
  });
  return counts;
}

// ---- compliance exports ----

export type ComplianceReportType = "audit" | "print" | "signatures";

export interface ComplianceFilter {
  from?: string;
  to?: string;
  templateId?: string;
  printer?: string;
  operator?: string;
}

const csvCell = (value: unknown): string => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csvLine = (cells: readonly unknown[]) => cells.map(csvCell).join(",");

function reportRows(db: Db, type: ComplianceReportType, filter: ComplianceFilter): { header: string[]; rows: unknown[][]; summary: string[] } {
  if (type === "audit") {
    const result = listAudit(db, {
      ...(filter.from ? { from: filter.from } : {}),
      ...(filter.to ? { to: filter.to } : {}),
      ...(filter.templateId ? { targetType: "template", targetId: filter.templateId } : {}),
      limit: 5000,
    });
    const rows = result.entries.map((entry) => [
      entry.id,
      entry.ts,
      entry.role,
      entry.actor,
      entry.action,
      entry.targetType,
      entry.targetId ?? "",
      entry.detail ?? "",
      entry.prevHash ?? "",
      entry.hash ?? "",
    ]);
    const chain = verifyAuditChain(db);
    return {
      header: ["id", "timestamp", "role", "actor", "action", "targetType", "targetId", "detail", "prevHash", "hash"],
      rows,
      summary: [`Audit chain verified: ${chain.ok ? "yes" : "NO"}`, `chained entries: ${chain.chained}`, `last hash: ${chain.lastHash ?? "-"}`],
    };
  }
  if (type === "print") {
    const page = listJobs(db, {
      ...(filter.from ? { from: filter.from } : {}),
      ...(filter.to ? { to: filter.to } : {}),
      ...(filter.templateId ? { templateId: filter.templateId } : {}),
      ...(filter.printer ? { printer: filter.printer } : {}),
      ...(filter.operator ? { operator: filter.operator } : {}),
      limit: 5000,
    });
    const rows = page.jobs.map((job) => [
      job.id,
      job.createdAt,
      job.finishedAt ?? "",
      job.printerId,
      job.templateId ?? "",
      job.templateVersion ?? "",
      job.operator ?? "",
      job.copies,
      job.status,
      job.channel,
      job.reprintOf ?? "",
      job.payloadHash,
      job.error ?? "",
    ]);
    return {
      header: ["id", "createdAt", "finishedAt", "printerId", "templateId", "templateVersion", "operator", "copies", "status", "channel", "reprintOf", "payloadHash", "error"],
      rows,
      summary: [`Print jobs in range: ${page.total}`],
    };
  }
  const signatures = listSignatures(db, {
    ...(filter.from ? { from: filter.from } : {}),
    ...(filter.to ? { to: filter.to } : {}),
    ...(filter.templateId ? { targetType: "template", targetId: filter.templateId } : {}),
    limit: 5000,
  });
  const rows = signatures.map((sig) => [
    sig.id,
    sig.ts,
    sig.actor,
    sig.role,
    sig.meaning,
    sig.reason,
    sig.targetType,
    sig.targetId,
    sig.targetHash,
    sig.signatureHash,
  ]);
  return {
    header: ["id", "timestamp", "actor", "role", "meaning", "reason", "targetType", "targetId", "targetHash", "signatureHash"],
    rows,
    summary: [`Electronic signatures in range: ${signatures.length}`],
  };
}

export function buildComplianceCsv(db: Db, type: ComplianceReportType, filter: ComplianceFilter = {}) {
  const report = reportRows(db, type, filter);
  const lines = [
    `# LWLabel compliance evidence report (${type})`,
    ...report.summary.map((line) => `# ${line}`),
    csvLine(report.header),
    ...report.rows.map(csvLine),
  ];
  return { filename: `lwlabel-${type}-report.csv`, content: `\uFEFF${lines.join("\r\n")}\r\n`, rowCount: report.rows.length };
}

const pdfText = (value: string): string => {
  const ascii = value.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (c) => `\\${c}`);
  return ascii.length > 150 ? `${ascii.slice(0, 147)}...` : ascii;
};

/** Minimal valid PDF 1.4 evidence report (ASCII text, Courier). */
export function buildCompliancePdf(db: Db, type: ComplianceReportType, filter: ComplianceFilter = {}, generatedAt = new Date()): Uint8Array {
  const report = reportRows(db, type, filter);
  const lines: string[] = [
    `LWLabel compliance evidence report — ${type}`,
    `Generated: ${generatedAt.toISOString()}`,
    `Filter: ${JSON.stringify(filter)}`,
    ...report.summary,
    `Rows: ${report.rows.length} (max 200 for PDF; use CSV for complete export)`,
    "-".repeat(100),
    report.header.join(" | "),
    ...report.rows.slice(0, 200).map((row) => row.map((cell) => String(cell ?? "")).join(" | ")),
  ];
  const linesPerPage = 66;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerPage) pages.push(lines.slice(i, i + linesPerPage));
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const text = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (n: number, body: string) => {
    offsets[n] = length;
    text(`${n} 0 obj\n${body}\nendobj\n`);
  };
  text("%PDF-1.4\n");
  const pageCount = pages.length;
  const pageIds = pages.map((_, i) => 4 + i * 2);
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`);
  object(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");
  pages.forEach((pageLines, i) => {
    const pageId = pageIds[i] ?? 4;
    const contentId = pageId + 1;
    let stream = "BT\n/F1 7.5 Tf\n36 TL\n36 756 Td\n";
    for (const line of pageLines) stream += `(${pdfText(line)}) Tj\nT*\n`;
    stream += "ET\n";
    const bytes = encoder.encode(stream);
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    offsets[contentId] = length;
    text(`${contentId} 0 obj\n<< /Length ${bytes.length} >>\nstream\n`);
    chunks.push(bytes);
    length += bytes.length;
    text("endstream\nendobj\n");
  });
  const xrefOffset = length;
  const maxId = 3 + pageCount * 2;
  text(`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= maxId; n++) text(`${String(offsets[n] ?? 0).padStart(10, "0")} 00000 n \n`);
  text(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export const REPORT_FILENAME = (type: ComplianceReportType, format: "csv" | "pdf") => `lwlabel-${type}-report.${format}`;