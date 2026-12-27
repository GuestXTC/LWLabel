import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDb } from "./db.js";

const dirs: string[] = [];

const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), "lwlabel-db-"));
  dirs.push(dir);
  return join(dir, "lwlabel.db");
};

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const tables = (db: ReturnType<typeof openDb>) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    (row) => row.name,
  );

const now = "2026-12-11T22:00:00.000Z";

describe("openDb", () => {
  it("creates the library and print-log tables", () => {
    const db = openDb(":memory:");
    expect(tables(db)).toEqual(
      expect.arrayContaining([
        "audit_log",
        "auth_sessions",
        "print_jobs",
        "printers_cfg",
        "template_comments",
        "template_versions",
        "templates",
        "schema_migrations",
      ]),
    );
    db.close();
  });

  it("records the applied migration once", () => {
    const file = tempFile();
    const first = openDb(file);
    first.close();
    const second = openDb(file);
    const rows = second.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as { version: number }[];
    expect(rows.map((row) => row.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    second.close();
  });

  it("adds the variant columns to templates", () => {
    const db = openDb(":memory:");
    const cols = (db.prepare("PRAGMA table_info(templates)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(["variant_group", "variant_label"]));
    db.close();
  });

  it("cascades a template into its versions", () => {
    const db = openDb(":memory:");
    db.prepare(
      "INSERT INTO templates (id, name, width_mm, height_mm, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run("t1", "demo", 100, 50, now, now);
    db.prepare(
      "INSERT INTO template_versions (id, template_id, version, design_json, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run("v1", "t1", 1, "{}", "sha", now);

    db.prepare("DELETE FROM templates WHERE id = ?").run("t1");
    const left = db.prepare("SELECT COUNT(*) AS n FROM template_versions").get() as { n: number };
    expect(left.n).toBe(0);
    db.close();
  });

  it("rejects a version whose template does not exist", () => {
    const db = openDb(":memory:");
    expect(() =>
      db
        .prepare(
          "INSERT INTO template_versions (id, template_id, version, design_json, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run("v1", "missing", 1, "{}", "sha", now),
    ).toThrow(/FOREIGN KEY/i);
    db.close();
  });

  it("keeps a print job with its channel and reprint link", () => {
    const db = openDb(":memory:");
    const insert = db.prepare(
      `INSERT INTO print_jobs (id, printer_id, channel, payload, status, reprint_of, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    insert.run("j1", "tsc-usb", "native", "^XA^XZ", "done", null, now);
    insert.run("j2", "tsc-usb", "native", "^XA^XZ", "queued", "j1", now);

    const rows = db.prepare("SELECT id, channel, status, reprint_of FROM print_jobs ORDER BY id").all() as {
      id: string;
      channel: string;
      status: string;
      reprint_of: string | null;
    }[];
    expect(rows).toEqual([
      { id: "j1", channel: "native", status: "done", reprint_of: null },
      { id: "j2", channel: "native", status: "queued", reprint_of: "j1" },
    ]);
    db.close();
  });
});
