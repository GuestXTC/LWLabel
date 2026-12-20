import { OpenAPIHono, createRoute, z, type RouteConfig } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { stream } from "hono/streaming";
import {
  canonicalCloudTemplateDesign,
  createDraft,
  createDraftShape,
  designFileEnvelopeSchema,
  designReportSchema,
  dpmmSchema,
  exportZpl,
  exportZplInputSchema,
  exportZplReportSchema,
  getSchema,
  importZpl,
  importZplReportSchema,
  INSIDE_DESIGN_FILE,
  INSIDE_OBJECT_ENTRY,
  MAX_CLOUD_TEMPLATE_BYTES,
  patchDesign,
  patchDesignShape,
  schemaResultSchema,
  schemaToolError,
  strictShape,
  toolErrorSchema,
  validateDraft,
  validateDraftReportSchema,
  preflightBodyShape,
  preflightReportSchema,
  runPreflight,
  validateZpl,
  validateZplReportSchema,
  zplInputShape,
  type DesignFileJson,
  type PreflightDesignFile,
} from "@lwlabel/headless";
import { listAudit, recordAudit } from "./audit.js";
import { requireToken, toolError, type ServerEnv, type ServerRole } from "./auth.js";
import type { Db } from "./db.js";
import type { Printers } from "./printers.js";
import { MAX_DEADLINE_MS, queryPrinter, replyLineSchema, sendResultSchema, sendToPrinter, type ReplyLine } from "./printerSocket.js";
import {
  finishJob,
  getJob,
  importLocalJobs,
  listJobs,
  printJobStats,
  startJob,
  type LocalJobRow,
  type PrintStatus,
} from "./printJobs.js";
import {
  addVersion,
  archiveTemplate,
  createTemplate,
  diffVersions,
  getTemplateWithCurrent,
  getVersion,
  listTemplates,
  listVariants,
  listVersions,
  publishTemplate,
  reviewTemplate,
  rollback,
  TemplateError,
  updateTemplate,
} from "./templates.js";
import { addComment, listComments, setCommentResolved } from "./comments.js";

export interface AppOptions {
  token: string;
  /** Optional second token that may only call read routes. */
  readonlyToken?: string;
  version: string;
  printers: Printers;
  db: Db;
  /** Origins allowed to call the API from a browser. The desktop shell's
   *  webview origin is `http://tauri.localhost`; a server-served designer is
   *  same-origin and sends no Origin header, which CORS leaves alone. `*`
   *  lets any origin in — the bearer token stays the gate either way. */
  corsOrigins?: string[] | "*";
}

/** The desktop shell's webview origins, on every platform. */
export const DEFAULT_CORS_ORIGINS = ["http://tauri.localhost", "https://tauri.localhost", "tauri://localhost"] as const;

/** Same bound as the MCP transport, see packages/mcp-server/src/http.ts. */
const MAX_BODY_BYTES = 16 * 1024 * 1024;

const strictBody = <T extends z.ZodRawShape>(shape: T, belongs = "") => strictShape(shape, "field", "This route", belongs);

// The generator documents a multi-value literal by its first value only, so the enum restates every value.
const dpmmDoc = dpmmSchema.meta({ type: "number", enum: [...dpmmSchema.values] });
const draftBody = { ...createDraftShape, dpmm: dpmmDoc };
const zplBody = { ...zplInputShape, dpmm: z.optional(dpmmDoc) };

const json = <T extends z.ZodType>(schema: T, description: string) => ({ content: { "application/json": { schema } }, description });
const refusals = {
  400: json(toolErrorSchema, "What the input lacks"),
  401: json(toolErrorSchema, "Missing or wrong bearer token"),
  413: json(toolErrorSchema, "Body over 16 MiB"),
  415: json(toolErrorSchema, "Body is not application/json"),
  500: json(toolErrorSchema, "A server fault"),
};

const post = <T extends z.ZodRawShape, R extends z.ZodType>(operationId: string, path: string, body: T, belongs: string, result: R, summary: string) =>
  createRoute({
    method: "post",
    operationId,
    path,
    summary,
    security: [{ bearerAuth: [] }],
    request: { body: { ...json(strictBody(body, belongs), "request"), required: true } },
    responses: { 200: json(result, "The result and its report"), ...refusals },
  });

const printerPost = <P extends string, T extends z.ZodRawShape, A extends RouteConfig["responses"][number]>(operationId: string, path: P, body: T, answer: A, summary: string) =>
  createRoute({
    method: "post",
    operationId,
    path,
    summary,
    security: [{ bearerAuth: [] }],
    request: { params: z.object({ id: z.string() }), body: { ...json(strictBody(body), "request"), required: true } },
    responses: { 200: answer, 404: json(toolErrorSchema, "No printer with this id"), ...refusals },
  });

const routes = {
  draft: post("createDraft", "/draft", draftBody, INSIDE_OBJECT_ENTRY, designReportSchema, "Build a design file from a size and a list of objects"),
  validate: post("validateDraft", "/validate", designFileEnvelopeSchema.shape, INSIDE_DESIGN_FILE, validateDraftReportSchema, "Report a design file"),
  patch: post("patchDesign", "/patch", patchDesignShape, INSIDE_DESIGN_FILE, designReportSchema, "Edit a design file by operations"),
  export: post("exportZpl", "/export", exportZplInputSchema.shape, INSIDE_DESIGN_FILE, exportZplReportSchema, "Generate the ZPL of a design file"),
  import: post("importZpl", "/import", zplBody, "", importZplReportSchema, "Parse raw ZPL into a design file"),
  validateZpl: post("validateZpl", "/validate-zpl", zplBody, "", validateZplReportSchema, "Report raw ZPL without building a design"),
  preflight: post("preflight", "/preflight", preflightBodyShape, "", preflightReportSchema, "Check a design and its data before printing"),
  schema: createRoute({
    method: "get",
    operationId: "getSchema",
    path: "/schema",
    summary: "The object types and props a design file takes",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(schemaResultSchema, "The schema"),
      401: refusals[401],
      500: refusals[500],
    },
  }),
  printers: createRoute({
    method: "get",
    operationId: "listPrinters",
    path: "/printers",
    summary: "The printers the operator configured",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(z.object({ printers: z.array(z.object({ id: z.string(), name: z.string() })) }), "The printers by id and name"),
      401: refusals[401],
      500: refusals[500],
    },
  }),
  // The send keeps its original body shape; the extra fields only annotate the
  // print log, so an old client that sends `{ zpl }` still works unchanged.
  sendToPrinter: createRoute({
    method: "post",
    operationId: "sendToPrinter",
    path: "/printers/{id}/send",
    summary: "Send ZPL to a printer without waiting for a reply",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ id: z.string() }),
      body: {
        ...json(
          strictBody({
            zpl: z.string(),
            templateId: z.string().optional(),
            templateVersion: z.number().int().positive().optional(),
            operator: z.string().optional(),
            copies: z.number().int().min(1).max(999).optional(),
          }, "request"),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(sendResultSchema, "How the send ended"),
      404: json(toolErrorSchema, "No printer with this id"),
      ...refusals,
    },
  }),
  queryPrinter: printerPost(
    "queryPrinter",
    "/printers/{id}/query",
    { zpl: z.string(), deadlineMs: z.number().int().min(1).max(MAX_DEADLINE_MS).meta({ description: "Counts from the end of the write." }) },
    { content: { "application/x-ndjson": { schema: replyLineSchema } }, description: "The reply as it arrives, one JSON object per line. Closing the request ends the read." },
    "Send ZPL to a printer and stream its reply",
  ),
  health: createRoute({
    method: "get",
    operationId: "health",
    path: "/health",
    summary: "Liveness and the running version",
    responses: { 200: json(z.object({ ok: z.literal(true), version: z.string() }), "Alive") },
  }),
};

export const noSuchRoute = (c: Context) => c.json(toolError("no such route"), 404);

// ---- template library ----

const templateStatusSchema = z.enum(["draft", "in_review", "approved", "archived"]);

const designFileSchema = z
  .custom<DesignFileJson>((value) => typeof value === "object" && value !== null && "label" in value)
  .meta({ type: "object", additionalProperties: {}, description: "A LWLabel design file, with its label and pages" });

/** Inputs must be a canonical LWLabel label design, not arbitrary JSON, raw ZPL or binary data. */
function isLabelDesignFile(value: unknown): value is DesignFileJson {
  return canonicalCloudTemplateDesign(value).ok;
}

const designFileInputSchema = designFileSchema.refine(isLabelDesignFile, {
  message: `designFile must be a valid LWLabel label design (up to ${MAX_CLOUD_TEMPLATE_BYTES} bytes) with a positive label size and at least one page`,
});

function canonicalTemplateInput<T extends { designFile: DesignFileJson }>(input: T): T | null {
  const canonical = canonicalCloudTemplateDesign(input.designFile);
  return canonical.ok ? { ...input, designFile: canonical.value } : null;
}

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  folder: z.string(),
  widthMm: z.number(),
  heightMm: z.number(),
  dpi: z.number().int(),
  status: templateStatusSchema,
  currentVersion: z.number().int(),
  variantGroup: z.string().nullable(),
  variantLabel: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const templateVersionSchema = z.object({
  id: z.string(),
  templateId: z.string(),
  version: z.number().int(),
  note: z.string().nullable(),
  author: z.string().nullable(),
  sha256: z.string(),
  createdAt: z.string(),
});

const versionDetailSchema = templateVersionSchema.extend({ designFile: designFileSchema });

const idParams = z.object({ id: z.string() });
const versionParams = z.object({ id: z.string(), version: z.string().regex(/^\d+$/, "must be a version number") });
const versionOf = (raw: string) => Number.parseInt(raw, 10);

// ---- print log ----

const printChannelSchema = z.enum(["native", "raw", "gdi", "auto", "local"]);
const printStatusSchema = z.enum(["queued", "sent", "failed"]);

const printJobSchema = z.object({
  id: z.string(),
  templateId: z.string().nullable(),
  templateVersion: z.number().int().nullable(),
  printerId: z.string(),
  channel: printChannelSchema,
  payload: z.string(),
  dataSnapshot: z.string().nullable(),
  copies: z.number().int(),
  status: printStatusSchema,
  error: z.string().nullable(),
  operator: z.string().nullable(),
  reprintOf: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});

const printJobPageSchema = z.object({
  jobs: z.array(printJobSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

const printStatsBucketSchema = z.object({
  key: z.string(),
  total: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  copies: z.number().int(),
});

const printJobStatsSchema = z.object({
  total: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  copies: z.number().int(),
  byDay: z.array(printStatsBucketSchema),
  byPrinter: z.array(printStatsBucketSchema),
  byTemplate: z.array(printStatsBucketSchema),
  byOperator: z.array(printStatsBucketSchema),
  byChannel: z.array(printStatsBucketSchema),
});

const printJobsQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  printer: z.string().optional(),
  status: printStatusSchema.optional(),
  operator: z.string().optional(),
  // Query strings only; z.coerce would make the generated document a number.
  limit: z.string().regex(/^\d+$/, "must be a number").optional(),
  offset: z.string().regex(/^\d+$/, "must be a number").optional(),
});

const localJobRowSchema = z.object({
  ts: z.number().int().nonnegative(),
  transport: z.string(),
  target: z.string(),
  bytes: z.number().int().nonnegative(),
  result: z.string(),
  attempts: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
  detail: z.string().optional(),
  payloadPath: z.string().optional(),
  // Written by the shell since v0.11; older rows omit it.
  channel: z.enum(["native", "raw", "gdi"]).optional(),
});

const printJobRoutes = {
  stats: createRoute({
    method: "get",
    operationId: "printJobStats",
    path: "/print-jobs/stats",
    summary: "Counts and copies grouped by day, printer, template, operator and channel",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        printer: z.string().optional(),
        operator: z.string().optional(),
      }),
    },
    responses: { 200: json(printJobStatsSchema, "Totals plus five groupings"), ...refusals },
  }),
  list: createRoute({
    method: "get",
    operationId: "listPrintJobs",
    path: "/print-jobs",
    summary: "Search the print log by time, printer, status or operator",
    security: [{ bearerAuth: [] }],
    request: { query: printJobsQuery },
    responses: {
      200: json(printJobPageSchema, "One page of jobs, newest first, and the unpaged total"),
      ...refusals,
    },
  }),
  detail: createRoute({
    method: "get",
    operationId: "getPrintJob",
    path: "/print-jobs/{id}",
    summary: "One job with its payload and failure reason",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(printJobSchema, "The job"),
      404: json(toolErrorSchema, "No job with this id"),
      ...refusals,
    },
  }),
  reprint: createRoute({
    method: "post",
    operationId: "reprintJob",
    path: "/print-jobs/{id}/reprint",
    summary: "Send the same payload again and link the new job to the original",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(printJobSchema, "The new job, with reprintOf set"),
      404: json(toolErrorSchema, "No job with this id"),
      409: json(toolErrorSchema, "The job has no printable payload, or its printer is gone"),
      ...refusals,
    },
  }),
  importLocal: createRoute({
    method: "post",
    operationId: "importLocalPrintJobs",
    path: "/print-jobs/import",
    summary: "Copy desktop-only records in, skipping ones already imported",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(strictBody({ rows: z.array(localJobRowSchema) }, "request"), "request"),
        required: true,
      },
    },
    responses: {
      200: json(z.object({ imported: z.number().int(), skipped: z.number().int() }), "How many rows landed and how many were already there"),
      ...refusals,
    },
  }),
};

const reviewActionSchema = z.enum(["submit", "approve", "reject"]);

const templateCommentSchema = z.object({
  id: z.number().int(),
  templateId: z.string(),
  version: z.number().int().nullable(),
  author: z.string(),
  body: z.string(),
  resolved: z.boolean(),
  createdAt: z.string(),
});

const templateRoutes = {
  list: createRoute({
    method: "get",
    operationId: "listTemplates",
    path: "/templates",
    summary: "Search the template library",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        folder: z.string().optional(),
        q: z.string().optional(),
        status: templateStatusSchema.optional().meta({ description: "Defaults to every status but archived." }),
      }),
    },
    responses: { 200: json(z.object({ templates: z.array(templateSchema) }), "Newest first"), ...refusals },
  }),
  create: createRoute({
    method: "post",
    operationId: "createTemplate",
    path: "/templates",
    summary: "Create a template with its first version",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody(
            {
              name: z.string().min(1),
              folder: z.string().optional(),
              designFile: designFileInputSchema,
              note: z.string().optional(),
              author: z.string().optional(),
              variantGroup: z.string().min(1).optional(),
              variantLabel: z.string().min(1).optional(),
            },
            INSIDE_DESIGN_FILE,
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: { 200: json(templateSchema, "The template"), ...refusals },
  }),
  detail: createRoute({
    method: "get",
    operationId: "getTemplate",
    path: "/templates/{id}",
    summary: "A template and the body of its current version",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ template: templateSchema, current: versionDetailSchema }), "The template and its head version"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  patch: createRoute({
    method: "patch",
    operationId: "patchTemplate",
    path: "/templates/{id}",
    summary: "Rename, move or re-status a template",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody({
            name: z.string().min(1).optional(),
            folder: z.string().optional(),
            status: templateStatusSchema.optional().meta({ description: "archived is the same as DELETE." }),
          }),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateSchema, "The template"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  remove: createRoute({
    method: "delete",
    operationId: "archiveTemplate",
    path: "/templates/{id}",
    summary: "Archive a template; its versions stay for the print log",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(templateSchema, "The archived template"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  versions: createRoute({
    method: "get",
    operationId: "listTemplateVersions",
    path: "/templates/{id}/versions",
    summary: "The versions of a template, without their bodies",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ versions: z.array(templateVersionSchema) }), "Newest first"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  addVersion: createRoute({
    method: "post",
    operationId: "addTemplateVersion",
    path: "/templates/{id}/versions",
    summary: "Append a version and move the template's head to it",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody(
            { designFile: designFileInputSchema, note: z.string().optional(), author: z.string().optional() },
            INSIDE_DESIGN_FILE,
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateVersionSchema, "The new version"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
  versionDetail: createRoute({
    method: "get",
    operationId: "getTemplateVersion",
    path: "/templates/{id}/versions/{version}",
    summary: "The body of one version",
    security: [{ bearerAuth: [] }],
    request: { params: versionParams },
    responses: {
      200: json(versionDetailSchema, "The version and its design"),
      404: json(toolErrorSchema, "No such template or version"),
      ...refusals,
    },
  }),
  rollback: createRoute({
    method: "post",
    operationId: "rollbackTemplate",
    path: "/templates/{id}/rollback/{version}",
    summary: "Copy an old version into a new head version",
    security: [{ bearerAuth: [] }],
    request: { params: versionParams },
    responses: {
      200: json(templateVersionSchema, "The new version"),
      404: json(toolErrorSchema, "No such template or version"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
  publish: createRoute({
    method: "post",
    operationId: "publishTemplate",
    path: "/templates/{id}/publish",
    summary: "Mark a draft as approved",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(templateSchema, "The approved template"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "The template is archived"),
      ...refusals,
    },
  }),
  variants: createRoute({
    method: "get",
    operationId: "listTemplateVariants",
    path: "/templates/{id}/variants",
    summary: "Size variants in the same family as this template",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ group: z.string().nullable(), variants: z.array(templateSchema) }), "Variants in the family"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  diff: createRoute({
    method: "get",
    operationId: "diffTemplateVersions",
    path: "/templates/{id}/diff",
    summary: "Structural diff between two versions",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      query: z.object({
        from: z.string().regex(/^\d+$/, "must be a version number"),
        to: z.string().regex(/^\d+$/, "must be a version number"),
      }),
    },
    responses: {
      200: json(z.object({ diff: z.unknown() }), "Version diff"),
      404: json(toolErrorSchema, "No such template or version"),
      ...refusals,
    },
  }),
  review: createRoute({
    method: "post",
    operationId: "reviewTemplate",
    path: "/templates/{id}/review",
    summary: "Submit a draft for review, or approve / send back a template in review",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody({
            action: reviewActionSchema,
            actor: z.string().max(120).optional(),
            note: z.string().max(2000).optional(),
          }),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateSchema, "The template in its new state"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "That review transition is not allowed from the current status"),
      ...refusals,
    },
  }),
  comments: createRoute({
    method: "get",
    operationId: "listTemplateComments",
    path: "/templates/{id}/comments",
    summary: "Review comments and notes on a template",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: {
      200: json(z.object({ comments: z.array(templateCommentSchema) }), "Oldest first"),
      404: json(toolErrorSchema, "No template with this id"),
      ...refusals,
    },
  }),
  addComment: createRoute({
    method: "post",
    operationId: "addTemplateComment",
    path: "/templates/{id}/comments",
    summary: "Leave a comment on a template version",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(
          strictBody({
            body: z.string().min(1).max(2000),
            author: z.string().max(120).optional(),
            version: z.number().int().positive().optional(),
          }),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(templateCommentSchema, "The saved comment"),
      404: json(toolErrorSchema, "No template with this id"),
      409: json(toolErrorSchema, "The template is archived or the comment is empty"),
      ...refusals,
    },
  }),
  resolveComment: createRoute({
    method: "patch",
    operationId: "resolveTemplateComment",
    path: "/templates/{id}/comments/{commentId}",
    summary: "Mark a comment resolved or reopen it",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({ id: z.string(), commentId: z.string().regex(/^\d+$/, "must be a number") }),
      body: {
        ...json(strictBody({ resolved: z.boolean() }, "request"), "request"),
        required: true,
      },
    },
    responses: {
      200: json(templateCommentSchema, "The updated comment"),
      404: json(toolErrorSchema, "No such template or comment"),
      ...refusals,
    },
  }),
};

const auditEntrySchema = z.object({
  id: z.number().int(),
  ts: z.string(),
  role: z.enum(["admin", "viewer"]),
  actor: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  detail: z.string().nullable(),
});

const auditRoutes = {
  list: createRoute({
    method: "get",
    operationId: "listAuditLog",
    path: "/audit",
    summary: "Recent write operations, newest first (admin token only)",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        limit: z.string().regex(/^\d+$/, "must be a number").optional(),
        action: z.string().optional(),
        targetType: z.string().optional(),
        targetId: z.string().optional(),
      }),
    },
    responses: {
      200: json(z.object({ entries: z.array(auditEntrySchema), total: z.number().int() }), "One page of audit entries, newest first"),
      403: json(toolErrorSchema, "A read-only token cannot read the audit log"),
      ...refusals,
    },
  }),
};

/** The app without a listener, so tests drive it through `app.request()`. */
export function createApp({ token, readonlyToken, version, printers, db, corsOrigins = [...DEFAULT_CORS_ORIGINS] }: AppOptions) {
  if (token === "") throw new Error("the bearer token must not be empty");
  if (readonlyToken === "") throw new Error("the read-only token must not be empty when set");
  if (readonlyToken && readonlyToken === token) throw new Error("the read-only token must differ from the admin token");
  const audit = (role: ServerRole, action: string, targetType: string, targetId?: string | null, detail?: string | null, actor?: string | null) =>
    recordAudit(db, { role, actor, action, targetType, targetId, detail });
  const app = new OpenAPIHono<ServerEnv>({
    defaultHook: (result, c) => (result.success ? undefined : c.json(schemaToolError(result.error, "body"), 400)),
  }).basePath("/api/v1");

  // Before the token gate, so a preflight (which carries no Authorization)
  // gets its answer instead of a 401.
  app.use(
    "*",
    cors({
      origin: (origin) => (corsOrigins === "*" ? origin : corsOrigins.includes(origin) ? origin : undefined),
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type"],
      maxAge: 600,
    }),
  );

  // Hono and the validator answer in plain text, so every refusal is mapped to the ToolError shape.
  app.onError((err, c) => {
    if (err instanceof TemplateError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : 409);
    if (err instanceof HTTPException) return c.json(toolError(err.message || "request refused"), err.status);
    process.stderr.write(`${err.stack ?? err.message}\n`);
    return c.json(toolError("internal error"), 500);
  });
  app.notFound(noSuchRoute);

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", { type: "http", scheme: "bearer" });
  app.doc31("/openapi.json", { openapi: "3.1.0", info: { title: "LWLabel server", version } });
  app.openapi(routes.health, (c) => c.json({ ok: true as const, version }, 200));

  // Registered after the two public routes, so they alone answer without a token.
  app.use("*", requireToken(token, readonlyToken));
  app.post("*", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json(toolError("body exceeds 16 MiB"), 413) }));

  app.openapi(routes.draft, (c) => {
    const r = createDraft(c.req.valid("json"));
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.validate, (c) => {
    const r = validateDraft(c.req.valid("json").designFile);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.patch, (c) => {
    const { designFile, operations } = c.req.valid("json");
    const r = patchDesign(designFile, operations);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.export, (c) => {
    const { designFile, metadata, batch } = c.req.valid("json");
    const r = exportZpl(designFile, { metadata, batch });
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.import, (c) => {
    const { zpl, dpmm, widthMm, heightMm } = c.req.valid("json");
    const r = importZpl(zpl, dpmm, widthMm, heightMm);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.validateZpl, (c) => {
    const { zpl, dpmm, widthMm, heightMm } = c.req.valid("json");
    const r = validateZpl(zpl, dpmm, widthMm, heightMm);
    return r.ok ? c.json(r, 200) : c.json(r, 400);
  });
  app.openapi(routes.schema, (c) => c.json(getSchema(), 200));

  // Always 200: a failed check is the answer, not a request error. The desktop
  // gate reads `ok` and blocks the press on errors while showing warnings.
  app.openapi(routes.preflight, (c) => {
    const { designFile, data, printer, measured } = c.req.valid("json");
    return c.json(
      runPreflight({
        designFile: designFile as PreflightDesignFile,
        ...(data === undefined ? {} : { data }),
        ...(printer === undefined ? {} : { printer }),
        ...(measured === undefined ? {} : { measured }),
      }),
      200,
    );
  });

  app.openapi(templateRoutes.list, (c) => {
    const { folder, q, status } = c.req.valid("query");
    return c.json({ templates: listTemplates(db, { folder, q, status }) }, 200);
  });
  app.openapi(templateRoutes.create, (c) => {
    const input = canonicalTemplateInput(c.req.valid("json"));
    if (!input) return c.json(toolError("designFile must be a valid LWLabel label design"), 400);
    const made = createTemplate(db, input);
    audit(c.get("role"), "template.create", "template", made.id, made.name);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.detail, (c) => c.json(getTemplateWithCurrent(db, c.req.valid("param").id), 200));
  app.openapi(templateRoutes.patch, (c) => {
    const { id } = c.req.valid("param");
    const patch = c.req.valid("json");
    const made = updateTemplate(db, id, patch);
    audit(c.get("role"), "template.update", "template", id, JSON.stringify(patch));
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.remove, (c) => {
    const made = archiveTemplate(db, c.req.valid("param").id);
    audit(c.get("role"), "template.archive", "template", made.id, made.name);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.versions, (c) => c.json({ versions: listVersions(db, c.req.valid("param").id) }, 200));
  app.openapi(templateRoutes.addVersion, (c) => {
    const { id } = c.req.valid("param");
    const input = canonicalTemplateInput(c.req.valid("json"));
    if (!input) return c.json(toolError("designFile must be a valid LWLabel label design"), 400);
    const made = addVersion(db, id, input);
    audit(c.get("role"), "template.version", "template", id, `v${made.version}${input.note ? `: ${input.note}` : ""}`, input.author ?? null);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.versionDetail, (c) => {
    const { id, version } = c.req.valid("param");
    return c.json(getVersion(db, id, versionOf(version)), 200);
  });
  app.openapi(templateRoutes.rollback, (c) => {
    const { id, version } = c.req.valid("param");
    const made = rollback(db, id, versionOf(version));
    audit(c.get("role"), "template.rollback", "template", id, `to v${versionOf(version)} as v${made.version}`);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.publish, (c) => {
    const made = publishTemplate(db, c.req.valid("param").id);
    audit(c.get("role"), "template.publish", "template", made.id, made.name);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.variants, (c) => {
    const { id } = c.req.valid("param");
    const variants = listVariants(db, id);
    const template = getTemplateWithCurrent(db, id).template;
    return c.json({ group: template.variantGroup ?? template.id, variants }, 200);
  });
  app.openapi(templateRoutes.diff, (c) => {
    const { id } = c.req.valid("param");
    const { from, to } = c.req.valid("query");
    return c.json({ diff: diffVersions(db, id, versionOf(from), versionOf(to)) }, 200);
  });
  app.openapi(templateRoutes.review, (c) => {
    const { id } = c.req.valid("param");
    const { action, actor, note } = c.req.valid("json");
    const made = reviewTemplate(db, id, action);
    const trimmed = note?.trim();
    if (trimmed) addComment(db, id, { body: trimmed, author: actor, version: made.currentVersion });
    audit(c.get("role"), `template.${action}`, "template", id, trimmed || made.name, actor ?? null);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.comments, (c) => {
    const { id } = c.req.valid("param");
    return c.json({ comments: listComments(db, id) }, 200);
  });
  app.openapi(templateRoutes.addComment, (c) => {
    const { id } = c.req.valid("param");
    const input = c.req.valid("json");
    const made = addComment(db, id, input);
    audit(c.get("role"), "template.comment", "template", id, `v${made.version ?? "?"}: ${made.body.slice(0, 120)}`, made.author);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.resolveComment, (c) => {
    const { id, commentId } = c.req.valid("param");
    const { resolved } = c.req.valid("json");
    const made = setCommentResolved(db, id, Number(commentId), resolved);
    audit(c.get("role"), "template.comment.resolve", "template", id, `${resolved ? "resolved" : "reopened"} #${made.id}`);
    return c.json(made, 200);
  });

  // The answer leaves out host and port, since a printer is named by id.
  app.openapi(routes.printers, (c) => c.json({ printers: [...printers.values()].map(({ id, name }) => ({ id, name })) }, 200));
  app.openapi(routes.sendToPrinter, async (c) => {
    const printer = printers.get(c.req.valid("param").id);
    if (!printer) return c.json(toolError("no such printer"), 404);
    const { zpl, templateId, templateVersion, operator, copies } = c.req.valid("json");
    const job = startJob(db, {
      printerId: printer.id,
      channel: "raw",
      payload: zpl,
      templateId: templateId ?? null,
      templateVersion: templateVersion ?? null,
      operator: operator ?? null,
      copies: copies ?? 1,
    });
    const result = await sendToPrinter(printer, zpl);
    finishJob(db, job.id, result.kind === "sent" ? "sent" : "failed", result.kind === "sent" ? undefined : result.kind);
    audit(
      c.get("role"),
      "print.send",
      "print_job",
      job.id,
      `${printer.id} · ${result.kind} · ${copies ?? 1} copies${templateId ? ` · template ${templateId}@${templateVersion ?? ""}` : ""}`,
      operator ?? null,
    );
    return c.json(result, 200);
  });

  app.openapi(printJobRoutes.stats, (c) => {
    const { from, to, printer, operator } = c.req.valid("query");
    return c.json(
      printJobStats(db, {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(printer ? { printer } : {}),
        ...(operator ? { operator } : {}),
      }),
      200,
    );
  });
  app.openapi(printJobRoutes.list, (c) => {
    const { from, to, printer, status, operator, limit, offset } = c.req.valid("query");
    return c.json(
      listJobs(db, {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(printer ? { printer } : {}),
        ...(status ? { status: status as PrintStatus } : {}),
        ...(operator ? { operator } : {}),
        ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        ...(offset ? { offset: Number.parseInt(offset, 10) } : {}),
      }),
      200,
    );
  });
  app.openapi(printJobRoutes.detail, (c) => {
    const job = getJob(db, c.req.valid("param").id);
    return job ? c.json(job, 200) : c.json(toolError("no such print job"), 404);
  });
  app.openapi(printJobRoutes.reprint, async (c) => {
    const original = getJob(db, c.req.valid("param").id);
    if (!original) return c.json(toolError("no such print job"), 404);
    // Imported desktop rows carry "N bytes" or "file:<path>" instead of the bytes.
    if (original.payload.startsWith("file:") || /^\d+ bytes$/.test(original.payload)) {
      return c.json(toolError("this job has no printable payload; reprint from the source that produced it"), 409);
    }
    const printer = printers.get(original.printerId);
    if (!printer) return c.json(toolError("the printer of this job is no longer configured"), 409);
    const made = startJob(db, {
      printerId: original.printerId,
      channel: "raw",
      payload: original.payload,
      templateId: original.templateId,
      templateVersion: original.templateVersion,
      dataSnapshot: original.dataSnapshot,
      copies: original.copies,
      operator: original.operator,
      reprintOf: original.id,
    });
    const result = await sendToPrinter(printer, original.payload);
    const closed = finishJob(db, made.id, result.kind === "sent" ? "sent" : "failed", result.kind === "sent" ? undefined : result.kind);
    audit(c.get("role"), "print.reprint", "print_job", made.id, `reprint of ${original.id} · ${printer.id} · ${result.kind}`, original.operator);
    return c.json(closed ?? made, 200);
  });
  app.openapi(printJobRoutes.importLocal, (c) => {
    const made = importLocalJobs(db, c.req.valid("json").rows as LocalJobRow[]);
    audit(c.get("role"), "print.import", "print_job", null, `imported ${made.imported}, skipped ${made.skipped}`);
    return c.json(made, 200);
  });
  app.openapi(auditRoutes.list, (c) => {
    if (c.get("role") !== "admin") return c.json(toolError("only the admin token can read the audit log"), 403);
    const { limit, action, targetType, targetId } = c.req.valid("query");
    return c.json(
      listAudit(db, {
        ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        ...(action ? { action } : {}),
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
      }),
      200,
    );
  });
  app.openapi(routes.queryPrinter, (c) => {
    const printer = printers.get(c.req.valid("param").id);
    if (!printer) return c.json(toolError("no such printer"), 404);
    const { zpl, deadlineMs } = c.req.valid("json");
    c.header("Content-Type", "application/x-ndjson");
    // nginx buffers a proxied answer by default, which would hold the reply back until the read ends.
    c.header("X-Accel-Buffering", "no");
    // The route types take x-ndjson for a JSON type and allow it no answer, so the cast is needed.
    return stream(c, async (out) => {
      const stop = new AbortController();
      out.onAbort(() => stop.abort());
      const line = (reply: ReplyLine) => out.write(`${JSON.stringify(reply)}\n`);
      const last = await queryPrinter(printer, zpl, deadlineMs, stop.signal, (text) => void line({ kind: "text", text }));
      if (last !== "stopped") await line(last);
    }) as never;
  });
  return app;
}
