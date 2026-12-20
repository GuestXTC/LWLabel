import { createHash, randomUUID } from "node:crypto";
import type { DesignFileJson } from "@lwlabel/headless";
import type { Db } from "./db.js";

export type TemplateStatus = "draft" | "in_review" | "approved" | "archived";

export type TemplateReviewAction = "submit" | "approve" | "reject";

export interface Template {
  id: string;
  name: string;
  folder: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  status: TemplateStatus;
  currentVersion: number;
  /** Templates sharing a group id are size variants of one master design. */
  variantGroup: string | null;
  variantLabel: string | null;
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
  variant_group: string | null;
  variant_label: string | null;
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

const TEMPLATE_COLUMNS =
  "id, name, folder, width_mm, height_mm, dpi, status, current_ver, variant_group, variant_label, created_at, updated_at";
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
  variantGroup: row.variant_group ?? null,
  variantLabel: row.variant_label ?? null,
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
  variantGroup?: string;
  variantLabel?: string;
}

/** Creates a template and its first version in one transaction. */
export function createTemplate(db: Db, input: NewTemplateInput): Template {
  const { widthMm, heightMm, dpi } = labelOf(input.designFile);
  const id = randomUUID();
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO templates (id, name, folder, width_mm, height_mm, dpi, status, current_ver, variant_group, variant_label, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?, ?, ?)`,
    ).run(
      id,
      input.name,
      input.folder ?? "/",
      widthMm,
      heightMm,
      dpi,
      input.variantGroup ?? null,
      input.variantLabel ?? null,
      now,
      now,
    );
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
  if (template.status === "approved" || template.status === "in_review") {
    throw new TemplateError(
      "conflict",
      `a template that is ${template.status === "in_review" ? "in review" : "approved"} is locked; switch it back to draft before editing`,
    );
  }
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
  if (template.status === "approved" || template.status === "in_review") {
    throw new TemplateError(
      "conflict",
      `a template that is ${template.status === "in_review" ? "in review" : "approved"} is locked; switch it back to draft before rolling back`,
    );
  }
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

/**
 * Team review loop: draft → in_review → approved / draft. Archived templates
 * and out-of-order transitions are refused. `publishTemplate` stays as the
 * one-step admin shortcut.
 */
export function reviewTemplate(db: Db, id: string, action: TemplateReviewAction): Template {
  const row = templateRow(db, id);
  if (row.status === "archived") throw new TemplateError("conflict", "an archived template cannot be reviewed");
  if (action === "submit") {
    if (row.status !== "draft") throw new TemplateError("conflict", "only a draft template can be submitted for review");
    return updateTemplate(db, id, { status: "in_review" });
  }
  if (action === "approve") {
    if (row.status !== "in_review") throw new TemplateError("conflict", "only a template in review can be approved");
    return updateTemplate(db, id, { status: "approved" });
  }
  if (row.status !== "in_review") throw new TemplateError("conflict", "only a template in review can be sent back");
  return updateTemplate(db, id, { status: "draft" });
}

/** The size-variant family of a template: the master itself plus every
 *  template created with the same variant group. */
export function listVariants(db: Db, templateId: string): Template[] {
  const template = templateRow(db, templateId);
  const group = template.variant_group ?? template.id;
  const rows = db
    .prepare(
      `SELECT ${TEMPLATE_COLUMNS} FROM templates
       WHERE status != 'archived' AND (id = ? OR variant_group = ?)
       ORDER BY width_mm ASC, height_mm ASC, name ASC`,
    )
    .all(group, group) as unknown as TemplateRow[];
  return rows.map(asTemplate);
}

export interface FieldChange {
  path: string;
  from: unknown;
  to: unknown;
}

export interface ObjectChange {
  id: string;
  type: string;
  fields: FieldChange[];
}

export interface VersionDiff {
  templateId: string;
  fromVersion: number;
  toVersion: number;
  identical: boolean;
  labelChanges: FieldChange[];
  variables: { added: string[]; removed: string[]; changed: string[] };
  added: { id: string; type: string }[];
  removed: { id: string; type: string }[];
  changed: ObjectChange[];
}

interface LooseDesign {
  label?: Record<string, unknown>;
  pages?: { objects?: unknown[] }[];
  variables?: { id?: string; name?: string; defaultValue?: unknown }[];
}

function collectObjects(design: LooseDesign): Map<string, { id: string; type: string; fields: Record<string, unknown> }> {
  const map = new Map<string, { id: string; type: string; fields: Record<string, unknown> }>();
  const visit = (nodes: unknown[] | undefined) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      const rec = node as Record<string, unknown>;
      const { children, ...rest } = rec;
      const id = typeof rec.id === "string" ? rec.id : `#${map.size}`;
      map.set(id, { id, type: typeof rec.type === "string" ? rec.type : "unknown", fields: rest });
      if (Array.isArray(children)) visit(children);
    }
  };
  for (const page of design.pages ?? []) visit(page?.objects);
  return map;
}

function fieldDiffs(before: Record<string, unknown>, after: Record<string, unknown>): FieldChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  keys.delete("id");
  keys.delete("type");
  const out: FieldChange[] = [];
  for (const key of [...keys].sort()) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    out.push({ path: key, from: a ?? null, to: b ?? null });
  }
  return out;
}

/** Structural diff between two stored versions: label settings, variables and
 *  object-level additions / removals / property changes. */
export function diffVersions(db: Db, templateId: string, fromVersion: number, toVersion: number): VersionDiff {
  const from = getVersion(db, templateId, fromVersion);
  const to = getVersion(db, templateId, toVersion);
  const a = from.designFile as unknown as LooseDesign;
  const b = to.designFile as unknown as LooseDesign;
  const labelChanges = fieldDiffs(a.label ?? {}, b.label ?? {});
  const objsA = collectObjects(a);
  const objsB = collectObjects(b);
  const added: { id: string; type: string }[] = [];
  const removed: { id: string; type: string }[] = [];
  const changed: ObjectChange[] = [];
  for (const [id, objB] of objsB) {
    const objA = objsA.get(id);
    if (!objA) {
      added.push({ id: objB.id, type: objB.type });
      continue;
    }
    const fields = fieldDiffs(objA.fields, objB.fields);
    if (fields.length > 0 || objA.type !== objB.type) {
      if (objA.type !== objB.type) fields.unshift({ path: "type", from: objA.type, to: objB.type });
      changed.push({ id: objB.id, type: objB.type, fields });
    }
  }
  for (const [id, objA] of objsA) if (!objsB.has(id)) removed.push({ id: objA.id, type: objA.type });

  const varsA = new Map((a.variables ?? []).map((v) => [v.id ?? v.name ?? "", v]));
  const varsB = new Map((b.variables ?? []).map((v) => [v.id ?? v.name ?? "", v]));
  const varAdded: string[] = [];
  const varRemoved: string[] = [];
  const varChanged: string[] = [];
  for (const [id, vb] of varsB) {
    const label = vb.name ?? id;
    const va = varsA.get(id);
    if (!va) varAdded.push(label);
    else if (JSON.stringify(va) !== JSON.stringify(vb)) varChanged.push(label);
  }
  for (const [id, va] of varsA) if (!varsB.has(id)) varRemoved.push(va.name ?? id);

  const identical =
    labelChanges.length === 0 &&
    added.length === 0 &&
    removed.length === 0 &&
    changed.length === 0 &&
    varAdded.length === 0 &&
    varRemoved.length === 0 &&
    varChanged.length === 0;
  return {
    templateId,
    fromVersion,
    toVersion,
    identical,
    labelChanges,
    variables: { added: varAdded, removed: varRemoved, changed: varChanged },
    added,
    removed,
    changed,
  };
}
