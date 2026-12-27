/**
 * Parent/child packaging aggregation (SSCC pallet → case → item hierarchy).
 * A child code has at most one parent; links are stored in packaging_links
 * and exposed as a tree/CSV for reconciliation and ERP write-back.
 */
import type { Db } from "./db.js";

export type PackagingErrorCode = "invalid" | "not_found" | "conflict";

export class PackagingError extends Error {
  code: PackagingErrorCode;
  constructor(code: PackagingErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface PackagingLink {
  id: number;
  parentCode: string;
  childCode: string;
  parentLevel: string | null;
  childLevel: string | null;
  gtin: string | null;
  lot: string | null;
  expiry: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
}

interface PackagingRow {
  id: number;
  parent_code: string;
  child_code: string;
  parent_level: string | null;
  child_level: string | null;
  gtin: string | null;
  lot: string | null;
  expiry: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
}

const COLUMNS = "id, parent_code, child_code, parent_level, child_level, gtin, lot, expiry, created_at, created_by, updated_at";

const asLink = (row: PackagingRow): PackagingLink => ({
  id: row.id,
  parentCode: row.parent_code,
  childCode: row.child_code,
  parentLevel: row.parent_level,
  childLevel: row.child_level,
  gtin: row.gtin,
  lot: row.lot,
  expiry: row.expiry,
  createdAt: row.created_at,
  createdBy: row.created_by,
  updatedAt: row.updated_at,
});

const MAX_CODE_LENGTH = 128;

function normalizeCode(raw: unknown, field: string): string {
  if (typeof raw !== "string") throw new PackagingError("invalid", `${field} must be a string`);
  const code = raw.trim();
  if (code === "") throw new PackagingError("invalid", `${field} must not be empty`);
  if (code.length > MAX_CODE_LENGTH) throw new PackagingError("invalid", `${field} exceeds ${MAX_CODE_LENGTH} characters`);
  if ([...code].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) {
    throw new PackagingError("invalid", `${field} contains control characters`);
  }
  return code;
}

function optionalText(raw: unknown, field: string, max = 128): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") throw new PackagingError("invalid", `${field} must be a string`);
  const text = raw.trim();
  if (text === "") return null;
  if (text.length > max) throw new PackagingError("invalid", `${field} exceeds ${max} characters`);
  return text;
}

export interface LinkChildrenInput {
  parentCode: string;
  childCodes: readonly string[];
  parentLevel?: string | null;
  childLevel?: string | null;
  gtin?: string | null;
  lot?: string | null;
  expiry?: string | null;
  actor?: string | null;
}

export interface LinkChildrenResult {
  parentCode: string;
  linked: number;
  updated: number;
  children: PackagingLink[];
}

function transaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function parentOf(db: Db, childCode: string): string | null {
  const row = db.prepare("SELECT parent_code FROM packaging_links WHERE child_code = ?").get(childCode) as
    | { parent_code: string }
    | undefined;
  return row?.parent_code ?? null;
}

/** True when `ancestor` is the same as or above `code` in the existing tree. */
function isAncestorOrSelf(db: Db, ancestor: string, code: string): boolean {
  let current: string | null = code;
  const seen = new Set<string>();
  while (current !== null && !seen.has(current)) {
    if (current === ancestor) return true;
    seen.add(current);
    current = parentOf(db, current);
  }
  return false;
}

/** Link children under a parent code; existing children are moved (re-parented). */
export function linkChildren(db: Db, input: LinkChildrenInput): LinkChildrenResult {
  const parentCode = normalizeCode(input.parentCode, "parentCode");
  if (!Array.isArray(input.childCodes) || input.childCodes.length === 0) {
    throw new PackagingError("invalid", "childCodes must contain at least one code");
  }
  if (input.childCodes.length > 1000) throw new PackagingError("invalid", "childCodes must contain at most 1000 codes");
  const parentLevel = optionalText(input.parentLevel, "parentLevel", 32);
  const childLevel = optionalText(input.childLevel, "childLevel", 32);
  const gtin = optionalText(input.gtin, "gtin", 32);
  const lot = optionalText(input.lot, "lot", 64);
  const expiry = optionalText(input.expiry, "expiry", 32);
  const actor = optionalText(input.actor, "actor", 64) ?? "system";
  const children = input.childCodes.map((child, index) => normalizeCode(child, `childCodes[${index}]`));
  if (new Set(children).size !== children.length) throw new PackagingError("invalid", "childCodes contains duplicates");
  for (const child of children) {
    if (child === parentCode) throw new PackagingError("conflict", `cannot link ${parentCode} to itself`);
    // Re-parenting under one of its own descendants would create a cycle.
    if (isAncestorOrSelf(db, child, parentCode)) {
      throw new PackagingError("conflict", `linking ${parentCode} under ${child} would create a cycle`);
    }
  }
  const now = new Date().toISOString();
  return transaction(db, () => {
    let linked = 0;
    let updated = 0;
    const insert = db.prepare(
      `INSERT INTO packaging_links (parent_code, child_code, parent_level, child_level, gtin, lot, expiry, created_at, created_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const update = db.prepare(
      `UPDATE packaging_links SET parent_code = ?, parent_level = ?, child_level = ?, gtin = COALESCE(?, gtin), lot = COALESCE(?, lot), expiry = COALESCE(?, expiry), updated_at = ?
       WHERE child_code = ?`,
    );
    for (const child of children) {
      const existing = db.prepare("SELECT id FROM packaging_links WHERE child_code = ?").get(child) as { id: number } | undefined;
      if (existing) {
        update.run(parentCode, parentLevel, childLevel, gtin, lot, expiry, now, child);
        updated++;
      } else {
        insert.run(parentCode, child, parentLevel, childLevel, gtin, lot, expiry, now, actor, now);
        linked++;
      }
    }
    const rows = db
      .prepare(`SELECT ${COLUMNS} FROM packaging_links WHERE parent_code = ? ORDER BY id`)
      .all(parentCode) as unknown as PackagingRow[];
    return { parentCode, linked, updated, children: rows.map(asLink) };
  });
}

/** Remove a child from its parent; returns false when the child was not linked. */
export function unlinkChild(db: Db, rawChildCode: string): boolean {
  const childCode = normalizeCode(rawChildCode, "childCode");
  const result = db.prepare("DELETE FROM packaging_links WHERE child_code = ?").run(childCode);
  return Number(result.changes) > 0;
}

/** Detach every child of a parent; returns the number of removed links. */
export function clearChildren(db: Db, rawParentCode: string): number {
  const parentCode = normalizeCode(rawParentCode, "parentCode");
  const result = db.prepare("DELETE FROM packaging_links WHERE parent_code = ?").run(parentCode);
  return Number(result.changes);
}

export function getParentLink(db: Db, rawChildCode: string): PackagingLink | null {
  const childCode = normalizeCode(rawChildCode, "childCode");
  const row = db.prepare(`SELECT ${COLUMNS} FROM packaging_links WHERE child_code = ?`).get(childCode) as
    | PackagingRow
    | undefined;
  return row ? asLink(row) : null;
}

export function listChildren(db: Db, rawParentCode: string): PackagingLink[] {
  const parentCode = normalizeCode(rawParentCode, "parentCode");
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM packaging_links WHERE parent_code = ? ORDER BY id`)
    .all(parentCode) as unknown as PackagingRow[];
  return rows.map(asLink);
}

/** Codes that are parents but never children, optionally limited to a search prefix. */
export function listAggregationRoots(db: Db, limit = 100): string[] {
  const rows = db
    .prepare(
      `SELECT DISTINCT parent_code FROM packaging_links
       WHERE parent_code NOT IN (SELECT child_code FROM packaging_links)
       ORDER BY parent_code LIMIT ?`,
    )
    .all(Math.min(Math.max(1, Math.trunc(limit)), 500)) as unknown as { parent_code: string }[];
  return rows.map((r) => r.parent_code);
}

export interface PackagingNode {
  code: string;
  children: PackagingNode[];
}

export interface PackagingTree {
  root: string;
  children: PackagingNode[];
  /** Number of links in the returned subtree. */
  links: number;
  /** Number of distinct nodes including the root. */
  nodes: number;
  /** Leaf nodes (no children) below the root. */
  leaves: number;
  maxDepth: number;
  truncated: boolean;
}

/** Build the nested packaging tree below `rootCode` (breadth-first, cycle-safe). */
export function getAggregationTree(db: Db, rawRootCode: string, maxNodes = 5000): PackagingTree {
  const root = normalizeCode(rawRootCode, "root");
  const childrenStmt = db.prepare(`SELECT ${COLUMNS} FROM packaging_links WHERE parent_code = ? ORDER BY id`);
  const visited = new Set<string>([root]);
  let links = 0;
  let leaves = 0;
  let maxDepth = 0;
  let truncated = false;
  const loadChildren = (code: string, depth: number): PackagingNode[] => {
    if (depth > 64) {
      truncated = true;
      return [];
    }
    const rows = childrenStmt.all(code) as unknown as PackagingRow[];
    const nodes: PackagingNode[] = [];
    for (const row of rows) {
      if (visited.has(row.child_code)) continue;
      if (visited.size >= maxNodes) {
        truncated = true;
        break;
      }
      visited.add(row.child_code);
      links++;
      maxDepth = Math.max(maxDepth, depth);
      const node: PackagingNode = { code: row.child_code, children: [] };
      node.children = loadChildren(row.child_code, depth + 1);
      if (node.children.length === 0) leaves++;
      nodes.push(node);
    }
    return nodes;
  };
  const children = loadChildren(root, 1);
  if (children.length === 0) leaves = 0;
  return { root, children, links, nodes: visited.size, leaves, maxDepth, truncated };
}

export interface PackagingSummary {
  root: string;
  directChildren: number;
  totalNodes: number;
  leaves: number;
  maxDepth: number;
  truncated: boolean;
}

export function aggregationSummary(db: Db, rawRootCode: string): PackagingSummary {
  const tree = getAggregationTree(db, rawRootCode);
  return {
    root: tree.root,
    directChildren: tree.children.length,
    totalNodes: tree.nodes,
    leaves: tree.leaves,
    maxDepth: tree.maxDepth,
    truncated: tree.truncated,
  };
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export interface PackagingLinkFilter {
  root?: string;
  parentCode?: string;
  childCode?: string;
  limit?: number;
}

function collectSubtreeLinks(db: Db, root: string): PackagingLink[] {
  const childrenStmt = db.prepare(`SELECT ${COLUMNS} FROM packaging_links WHERE parent_code = ? ORDER BY id`);
  const visited = new Set<string>([root]);
  const out: PackagingLink[] = [];
  const queue: { code: string; depth: number }[] = [{ code: root, depth: 0 }];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    if (current.depth > 64) continue;
    for (const row of childrenStmt.all(current.code) as unknown as PackagingRow[]) {
      if (visited.has(row.child_code)) continue;
      visited.add(row.child_code);
      out.push(asLink(row));
      if (out.length >= 20000) return out;
      queue.push({ code: row.child_code, depth: current.depth + 1 });
    }
  }
  return out;
}

/** List links in the subtree of root (or all matching filters, capped). */
export function listAggregationLinks(db: Db, filter: PackagingLinkFilter = {}): PackagingLink[] {
  if (filter.root) return collectSubtreeLinks(db, normalizeCode(filter.root, "root"));
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.parentCode) {
    where.push("parent_code = ?");
    params.push(normalizeCode(filter.parentCode, "parentCode"));
  }
  if (filter.childCode) {
    where.push("child_code = ?");
    params.push(normalizeCode(filter.childCode, "childCode"));
  }
  const limit = Math.min(Math.max(1, Math.trunc(filter.limit ?? 5000)), 20000);
  params.push(limit);
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM packaging_links ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY id LIMIT ?`)
    .all(...params) as unknown as PackagingRow[];
  return rows.map(asLink);
}

/** CSV of aggregation links for audit / ERP reconciliation (UTF-8 BOM). */
export function exportAggregationCsv(db: Db, filter: PackagingLinkFilter = {}): { content: string; rows: number } {
  const links = listAggregationLinks(db, filter);
  const header = "parent_code,child_code,parent_level,child_level,gtin,lot,expiry,created_at,created_by,updated_at";
  const lines = links.map((link) =>
    [
      link.parentCode,
      link.childCode,
      link.parentLevel,
      link.childLevel,
      link.gtin,
      link.lot,
      link.expiry,
      link.createdAt,
      link.createdBy,
      link.updatedAt,
    ]
      .map(csvCell)
      .join(","),
  );
  return { content: `\ufeff${[header, ...lines].join("\r\n")}\r\n`, rows: links.length };
}

export interface AggregationImportRow {
  parentCode: string;
  childCode: string;
  parentLevel?: string | null;
  childLevel?: string | null;
  gtin?: string | null;
  lot?: string | null;
  expiry?: string | null;
}

export interface AggregationImportResult {
  ok: boolean;
  linked: number;
  updated: number;
  errors: { index: number; message: string }[];
}

/** Batch write-back of aggregation rows; stops on the first invalid row per line. */
export function importAggregationRows(
  db: Db,
  rows: readonly AggregationImportRow[],
  actor: string | null,
): AggregationImportResult {
  if (!Array.isArray(rows) || rows.length === 0) throw new PackagingError("invalid", "rows must be a non-empty array");
  if (rows.length > 5000) throw new PackagingError("invalid", "rows must contain at most 5000 entries");
  let linked = 0;
  let updated = 0;
  const errors: { index: number; message: string }[] = [];
  for (const [index, row] of rows.entries()) {
    try {
      const child = normalizeCode(row.childCode, "childCode");
      const result = linkChildren(db, {
        parentCode: row.parentCode,
        childCodes: [child],
        parentLevel: row.parentLevel ?? null,
        childLevel: row.childLevel ?? null,
        gtin: row.gtin ?? null,
        lot: row.lot ?? null,
        expiry: row.expiry ?? null,
        actor,
      });
      linked += result.linked;
      updated += result.updated;
    } catch (error) {
      errors.push({ index, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return { ok: errors.length === 0, linked, updated, errors };
}

/** Parse a simple two-column CSV (parent_code,child_code[,lot...]) for write-back. */
export function parseAggregationCsv(text: string): AggregationImportRow[] {
  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) throw new PackagingError("invalid", "CSV is empty");
  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else current += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") {
        cells.push(current);
        current = "";
      } else current += ch;
    }
    cells.push(current);
    return cells.map((cell) => cell.trim());
  };
  const header = parseLine(lines[0] ?? "").map((h) => h.toLowerCase());
  const hasHeader = header.includes("parent_code") || header.includes("parent");
  const rows: AggregationImportRow[] = [];
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const cells = parseLine(line);
    if (cells.length < 2) throw new PackagingError("invalid", `invalid CSV row: ${line}`);
    const get = (name: string, index: number): string | undefined => {
      const pos = hasHeader ? header.indexOf(name) : -1;
      return (pos >= 0 ? cells[pos] : cells[index]) ?? undefined;
    };
    rows.push({
      parentCode: get("parent_code", 0) ?? "",
      childCode: get("child_code", 1) ?? "",
      ...(get("parent_level", 2) ? { parentLevel: get("parent_level", 2) } : {}),
      ...(get("child_level", 3) ? { childLevel: get("child_level", 3) } : {}),
      ...(get("gtin", 4) ? { gtin: get("gtin", 4) } : {}),
      ...(get("lot", 5) ? { lot: get("lot", 5) } : {}),
      ...(get("expiry", 6) ? { expiry: get("expiry", 6) } : {}),
    });
  }
  return rows;
}