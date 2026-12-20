import type { Db } from "./db.js";
import { getTemplate, TemplateError } from "./templates.js";

export interface TemplateComment {
  id: number;
  templateId: string;
  version: number | null;
  author: string;
  body: string;
  resolved: boolean;
  createdAt: string;
}

interface CommentRow {
  id: number;
  template_id: string;
  version: number | null;
  author: string;
  body: string;
  resolved: number;
  created_at: string;
}

const asComment = (row: CommentRow): TemplateComment => ({
  id: row.id,
  templateId: row.template_id,
  version: row.version,
  author: row.author,
  body: row.body,
  resolved: row.resolved === 1,
  createdAt: row.created_at,
});

const MAX_BODY = 2000;

export function listComments(db: Db, templateId: string): TemplateComment[] {
  getTemplate(db, templateId);
  const rows = db
    .prepare(
      "SELECT id, template_id, version, author, body, resolved, created_at FROM template_comments WHERE template_id = ? ORDER BY id ASC",
    )
    .all(templateId) as unknown as CommentRow[];
  return rows.map(asComment);
}

export interface AddCommentInput {
  body: string;
  author?: string;
  version?: number;
}

export function addComment(db: Db, templateId: string, input: AddCommentInput): TemplateComment {
  const template = getTemplate(db, templateId);
  if (template.status === "archived") throw new TemplateError("conflict", "an archived template cannot be commented on");
  const body = input.body.trim();
  if (body === "") throw new TemplateError("conflict", "comment body must not be empty");
  if (body.length > MAX_BODY) throw new TemplateError("conflict", `comment body must be at most ${MAX_BODY} characters`);
  const author = (input.author ?? "admin").trim() || "admin";
  const version = input.version ?? template.currentVersion;
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO template_comments (template_id, version, author, body, resolved, created_at) VALUES (?, ?, ?, ?, 0, ?)",
    )
    .run(templateId, version, author, body, createdAt);
  const row = db
    .prepare(
      "SELECT id, template_id, version, author, body, resolved, created_at FROM template_comments WHERE id = ?",
    )
    .get(Number(result.lastInsertRowid)) as unknown as CommentRow;
  return asComment(row);
}

export function setCommentResolved(db: Db, templateId: string, commentId: number, resolved: boolean): TemplateComment {
  getTemplate(db, templateId);
  const existing = db
    .prepare("SELECT id FROM template_comments WHERE id = ? AND template_id = ?")
    .get(commentId, templateId) as { id: number } | undefined;
  if (!existing) throw new TemplateError("not_found", `no comment ${commentId} on template ${templateId}`);
  db.prepare("UPDATE template_comments SET resolved = ? WHERE id = ?").run(resolved ? 1 : 0, commentId);
  const row = db
    .prepare(
      "SELECT id, template_id, version, author, body, resolved, created_at FROM template_comments WHERE id = ?",
    )
    .get(commentId) as unknown as CommentRow;
  return asComment(row);
}