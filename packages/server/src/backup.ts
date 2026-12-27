import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Db } from "./db.js";

export interface BackupBundle {
  format: "lwlabel-backup";
  version: 1;
  schemaVersion: number;
  createdAt: string;
  tables: Record<string, Record<string, unknown>[]>;
  checksum: string;
}

export interface BackupFileInfo {
  filename: string;
  path: string;
  size: number;
  checksum: string;
  createdAt: string;
  schemaVersion: number;
}

const quoteIdent = (name: string): string => `"${name.replaceAll('"', '""')}"`;

function backupTableNames(db: Db): string[] {
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migrations' ORDER BY name")
    .all() as { name: string }[];
  return rows.map((r) => r.name).filter((name) => /^[A-Za-z0-9_]+$/.test(name));
}

function schemaVersion(db: Db): number {
  const row = db.prepare("SELECT MAX(version) AS version FROM schema_migrations").get() as { version: number | null } | undefined;
  return row?.version ?? 0;
}

function bundleChecksum(tables: Record<string, Record<string, unknown>[]>): string {
  return createHash("sha256").update(JSON.stringify(tables)).digest("hex");
}

/** Full logical backup as a self-describing, checksummed JSON bundle. */
export function createBackupBundle(db: Db, now = new Date().toISOString()): BackupBundle {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const name of backupTableNames(db)) {
    tables[name] = db.prepare(`SELECT * FROM ${quoteIdent(name)} ORDER BY rowid`).all() as Record<string, unknown>[];
  }
  return {
    format: "lwlabel-backup",
    version: 1,
    schemaVersion: schemaVersion(db),
    createdAt: now,
    tables,
    checksum: bundleChecksum(tables),
  };
}

export function verifyBackupBundle(input: unknown): BackupBundle {
  if (!input || typeof input !== "object") throw new Error("backup must be a JSON object");
  const b = input as Partial<BackupBundle>;
  if (b.format !== "lwlabel-backup" || b.version !== 1) throw new Error("unsupported backup format/version");
  if (!b.tables || typeof b.tables !== "object") throw new Error("backup tables missing");
  if (typeof b.checksum !== "string" || b.checksum !== bundleChecksum(b.tables)) throw new Error("backup checksum mismatch");
  if (typeof b.schemaVersion !== "number") throw new Error("backup schemaVersion missing");
  return b as BackupBundle;
}

/**
 * Restore a verified bundle into an existing migrated database. Foreign keys
 * are switched off for the swap and the whole replacement is transactional, so
 * a failure leaves the previous data intact. schema_migrations is preserved.
 */
export function restoreBackupBundle(db: Db, rawBundle: unknown): { restored: Record<string, number>; schemaVersion: number } {
  const bundle = verifyBackupBundle(rawBundle);
  const currentSchema = schemaVersion(db);
  if (bundle.schemaVersion > currentSchema) {
    throw new Error(`backup schema version ${bundle.schemaVersion} is newer than this server (${currentSchema})`);
  }
  const known = new Set(backupTableNames(db));
  for (const name of Object.keys(bundle.tables)) {
    if (!/^[A-Za-z0-9_]+$/.test(name) || !known.has(name)) throw new Error(`backup references unknown table: ${name}`);
  }
  const fk = db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number } | undefined;
  const hadFk = fk?.foreign_keys === 1;
  db.exec("PRAGMA foreign_keys = OFF");
  const restored: Record<string, number> = {};
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const name of known) db.prepare(`DELETE FROM ${quoteIdent(name)}`).run();
    for (const name of known) {
      const rows = bundle.tables[name] ?? [];
      if (rows.length === 0) {
        restored[name] = 0;
        continue;
      }
      const cols = (db.prepare(`PRAGMA table_info(${quoteIdent(name)})`).all() as { name: string }[]).map((c) => c.name);
      for (const row of rows) {
        const keys = Object.keys(row).filter((k) => cols.includes(k));
        if (keys.length === 0) throw new Error(`backup row for ${name} has no known columns`);
        const sql = `INSERT INTO ${quoteIdent(name)} (${keys.map(quoteIdent).join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`;
        db.prepare(sql).run(...keys.map((k) => row[k] as string | number | bigint | Uint8Array | null));
      }
      restored[name] = rows.length;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    if (hadFk) db.exec("PRAGMA foreign_keys = ON");
    throw error;
  }
  if (hadFk) db.exec("PRAGMA foreign_keys = ON");
  const violations = db.prepare("PRAGMA foreign_key_check").all();
  if (violations.length > 0) throw new Error("restored database failed foreign_key_check");
  return { restored, schemaVersion: bundle.schemaVersion };
}

const safeStamp = (iso: string) => iso.replaceAll(":", "-").replaceAll(".", "-");

export function writeBackupFile(bundle: BackupBundle, dir: string): BackupFileInfo {
  const absolute = resolve(dir);
  mkdirSync(absolute, { recursive: true });
  const filename = `lwlabel-backup-${safeStamp(bundle.createdAt)}.json`;
  const path = join(absolute, filename);
  writeFileSync(path, JSON.stringify(bundle), "utf8");
  return {
    filename,
    path,
    size: statSync(path).size,
    checksum: bundle.checksum,
    createdAt: bundle.createdAt,
    schemaVersion: bundle.schemaVersion,
  };
}

export function listBackupFiles(dir: string): BackupFileInfo[] {
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => /^lwlabel-backup-.*\.json$/.test(n));
  } catch {
    return [];
  }
  const out: BackupFileInfo[] = [];
  for (const filename of names) {
    try {
      const path = join(resolve(dir), filename);
      const bundle = verifyBackupBundle(JSON.parse(readFileSync(path, "utf8")));
      out.push({
        filename,
        path,
        size: statSync(path).size,
        checksum: bundle.checksum,
        createdAt: bundle.createdAt,
        schemaVersion: bundle.schemaVersion,
      });
    } catch {
      // Ignore malformed files: they are not restorable backups.
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function readBackupFile(path: string): BackupBundle {
  return verifyBackupBundle(JSON.parse(readFileSync(path, "utf8")));
}