import { createHash, randomUUID } from "node:crypto";
import type { DesignFileJson } from "@zplab/headless";
import type { Db } from "./db.js";

export type TemplateStatus = "draft" | "approved" | "archived";

export interface Template {
  id: string;
  name: string;
  folder: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  status: TemplateStatus;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
}

/** A version without its body, which is what a list needs. */
export interface TemplateVersion {
  id: string;
  templateId: string;
  version: number;
  note: string | null;
  author: string | null;
  sha256: string;
  createdAt: string;
}

export interface VersionDetail extends TemplateVersion {
  designFile: DesignFileJson;
}

/** Why a template call failed; the routes turn the code into a status. */
export class TemplateError extends Error {
  readonly code: "not_found" | "conflict";

  constructor(code: "not_found" | "conflict", message: string) {
    super(message);
    this.name = "TemplateError";
    this.code = code;
  }
}

interface TemplateRow {
  id: string;
  name: string;
  folder: string;
  width_mm: number;
  height_mm: number;
  dpi: number;
  status: string;
  current_ver: number;
  created_at: string;
  updated_at: string;
}

interface VersionRow {
  id: string;
  template_id: string;
  version: number;
  note: string | null;
  author: string | null;
  sha256: string;
  created_at: string;
}

const TEMPLATE_COLUMNS = "id, name, folder, width_mm, height_mm, dpi, status, current_ver, created_at, updated_at";
const VERSION_COLUMNS = "id, template_id, version, note, author, sha256, created_at";

const asTemplate = (row: TemplateRow): Template => ({
  id: row.id,
  name: row.name,
  folder: row.folder,
  widthMm: row.width_mm,
  heightMm: row.height_mm,
  dpi: row.dpi,
  status: row.status as TemplateStatus,
  currentVersion: row.current_ver,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const asVersion = (row: VersionRow): TemplateVersion => ({
  id: row.id,
  templateId: row.template_id,
  version: row.version,
  note: row.note,
  author: row.author,
  sha256: row.sha256,
  createdAt: row.created_at,
});

/** The template's stored size and resolution, derived from the design's label. */
const labelOf = (designFile: DesignFileJson) => ({
  widthMm: designFile.label.widthMm,
  heightMm: designFile.label.heightMm,
  dpi: Math.round(designFile.label.dpmm * 25.4),
});

const digest = (designJson: string) => createHash("sha256").update(designJson).digest("hex");

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

function templateRow(db: Db, id: string): TemplateRow {
  const row = db.prepare(`SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE id = ?`).get(id) as TemplateRow | undefined;
  if (!row) throw new TemplateError("not_found", `no template with id ${id}`);
  return row;
}

function versionRow(db: Db, templateId: string, version: number): VersionRow & { design_json: string } {
  const row = db
    .prepare(`SELECT ${VERSION_COLUMNS}, design_json FROM template_versions WHERE template_id = ? AND version = ?`)
    .get(templateId, version) as (VersionRow & { design_json: string }) | undefined;
  if (!row) throw new TemplateError("not_found", `template ${templateId} has no version ${version}`);
  return row;
}

function insertVersion(
  db: Db,
  templateId: string,
  version: number,
  designJson: string,
  note: string | null,
  author: string | null,
  now: string,
): void {
  db.prepare(
    `INSERT INTO template_versions (id, template_id, version, design_json, note, author, sha256, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(randomUUID(), templateId, version, designJson, note, author, digest(designJson), now);
}

export interface NewTemplateInput {
  name: string;
  folder?: string;
  designFile: DesignFileJson;
  note?: string;
  author?: string;
}

/** Creates a template and its first version in one transaction. */
export function createTemplate(db: Db, input: NewTemplateInput): Template {
  const { widthMm, heightMm, dpi } = labelOf(input.designFile);
  const id = randomUUID();
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO templates (id, name, folder, width_mm, height_mm, dpi, status, current_ver, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)`,
    ).run(id, input.name, input.folder ?? "/", widthMm, heightMm, dpi, now, now);
    insertVersion(db, id, 1, JSON.stringify(input.designFile), input.note ?? null, input.author ?? null, now);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return asTemplate(templateRow(db, id));
}

export function listTemplates(db: Db, filter: { folder?: string; q?: string; status?: TemplateStatus } = {}): Template[] {
  const where: string[] = [];
  const args: string[] = [];
  // Archived templates stay out of the shelf unless asked for by status.
  if (filter.status) {
    where.push("status = ?");
    args.push(filter.status);
  } else {
    where.push("status != 'archived'");
  }
  if (filter.folder) {
    where.push("folder = ?");
    args.push(filter.folder);
  }
  if (filter.q) {
    where.push("name LIKE ? ESCAPE '\\'");
    args.push(`%${escapeLike(filter.q)}%`);
  }
  const sql = `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE ${where.join(" AND ")} ORDER BY updated_at DESC, name`;
  return (db.prepare(sql).all(...args) as unknown as TemplateRow[]).map(asTemplate);
}

export function getTemplate(db: Db, id: string): Template {
  return asTemplate(templateRow(db, id));
}

/** The template and the body of its current version, which is what opening it needs. */
export function getTemplateWithCurrent(db: Db, id: string): { template: Template; current: VersionDetail } {
  const template = asTemplate(templateRow(db, id));
  const row = versionRow(db, id, template.currentVersion);
  return {
    template,
    current: { ...asVersion(row), designFile: JSON.parse(row.design_json) as DesignFileJson },
  };
}

export interface TemplatePatch {
  name?: string;
  folder?: string;
  status?: TemplateStatus;
}

export function updateTemplate(db: Db, id: string, patch: TemplatePatch): Template {
  const row = templateRow(db, id);
  const name = patch.name ?? row.name;
  const folder = patch.folder ?? row.folder;
  const status = patch.status ?? row.status;
  db.prepare("UPDATE templates SET name = ?, folder = ?, status = ?, updated_at = ? WHERE id = ?").run(
    name,
    folder,
    status,
    new Date().toISOString(),
    id,
  );
  return asTemplate(templateRow(db, id));
}

/** Soft delete; the versions stay for the print-log references. */
export function archiveTemplate(db: Db, id: string): Template {
  templateRow(db, id);
  return updateTemplate(db, id, { status: "archived" });
}

export function listVersions(db: Db, templateId: string): TemplateVersion[] {
  templateRow(db, templateId);
  return (
    db.prepare(`SELECT ${VERSION_COLUMNS} FROM template_versions WHERE template_id = ? ORDER BY version DESC`).all(
      templateId,
    ) as unknown as VersionRow[]
  ).map(asVersion);
}

export interface NewVersionInput {
  designFile: DesignFileJson;
  note?: string;
  author?: string;
}

/** Appends the next version and moves the template's head to it. */
export function addVersion(db: Db, templateId: string, input: NewVersionInput): TemplateVersion {
  const template = templateRow(db, templateId);
  if (template.status === "archived") throw new TemplateError("conflict", "an archived template takes no new versions");
  const version = template.current_ver + 1;
  const now = new Date().toISOString();
  const designJson = JSON.stringify(input.designFile);
  db.exec("BEGIN");
  try {
    insertVersion(db, templateId, version, designJson, input.note ?? null, input.author ?? null, now);
    db.prepare("UPDATE templates SET current_ver = ?, updated_at = ? WHERE id = ?").run(version, now, templateId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return asVersion(versionRow(db, templateId, version));
}

export function getVersion(db: Db, templateId: string, version: number): VersionDetail {
  templateRow(db, templateId);
  const row = versionRow(db, templateId, version);
  return { ...asVersion(row), designFile: JSON.parse(row.design_json) as DesignFileJson };
}

/**
 * Copies an old version into a new head version. The stored JSON is copied verbatim,
 * so a rollback cannot change spacing or key order.
 */
export function rollback(db: Db, templateId: string, version: number): TemplateVersion {
  const template = templateRow(db, templateId);
  if (template.status === "archived") throw new TemplateError("conflict", "an archived template takes no new versions");
  const source = versionRow(db, templateId, version);
  const next = template.current_ver + 1;
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    insertVersion(db, templateId, next, source.design_json, `rollback of v${version}`, null, now);
    db.prepare("UPDATE templates SET current_ver = ?, updated_at = ? WHERE id = ?").run(next, now, templateId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return asVersion(versionRow(db, templateId, next));
}

export function publishTemplate(db: Db, id: string): Template {
  const row = templateRow(db, id);
  if (row.status === "archived") throw new TemplateError("conflict", "an archived template cannot be published");
  if (row.status === "approved") return asTemplate(row);
  return updateTemplate(db, id, { status: "approved" });
}
