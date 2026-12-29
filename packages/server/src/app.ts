import { OpenAPIHono, createRoute, z, type RouteConfig } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { routePath } from "hono/route";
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
import { GHS_PICTOGRAMS, validateGhsLabel, type GhsLabelData } from "@lwlabel/headless";
import { listAudit, recordAudit, verifyAuditChain } from "./audit.js";
import {
  applyRetention,
  buildComplianceCsv,
  buildCompliancePdf,
  ComplianceError,
  listSignatures,
  previewRetention,
  recordSignature,
  setRetentionSettings,
  verifySignatureConfirmation,
  type ComplianceReportType,
} from "./compliance.js";
import { createFailureLimiter, requireToken, toolError, type ServerEnv, type ServerRole } from "./auth.js";
import {
  buildPart11Evidence,
  renderPart11EvidenceMarkdown,
  VALIDATION_PROTOCOL_ID,
  VALIDATION_PROTOCOL_TEMPLATE,
} from "./part11.js";
import {
  OidcStateStore,
  SESSION_COOKIE,
  authenticateLdap,
  buildOidcAuthorizeUrl,
  completeOidcLogin,
  createSession,
  listSessions,
  revokeSession,
  revokeSessionByToken,
  type SsoConfig,
} from "./sso.js";
import {
  aggregationSummary,
  clearChildren,
  exportAggregationCsv,
  getAggregationTree,
  importAggregationRows,
  linkChildren,
  listAggregationLinks,
  listAggregationRoots,
  PackagingError,
  parseAggregationCsv,
  unlinkChild,
  type AggregationImportRow,
} from "./packaging.js";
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
import { authCan, requirePermission, type Permission } from "./auth.js";
import {
  ApiTokenError,
  createApiToken,
  listApiTokens,
  revokeApiToken,
  rotateApiToken,
} from "./apiTokens.js";
import { isServerRole, ROLE_PERMISSIONS, ALL_PERMISSIONS } from "./permissions.js";
import {
  acquireLease,
  claimNextClusterJob,
  clusterSnapshot,
  completeClusterJob,
  enqueueClusterJob,
  ensureTenant,
  failoverNode,
  getOfflineCache,
  heartbeatNode,
  listClusterJobs,
  listSyncSites,
  listTenants,
  pullSiteSync,
  pushSiteSync,
  reapExpired,
  validTenant,
  type ClusterJobStatus,
  type ClusterNodeRole,
  type SiteSyncItem,
} from "./cluster.js";
import {
  createBackupBundle,
  listBackupFiles,
  readBackupFile,
  restoreBackupBundle,
  writeBackupFile,
} from "./backup.js";
import {
  acknowledgeAlertEvent,
  collectLogs,
  createAlertRule,
  createMetricsRegistry,
  deleteAlertRule,
  evaluateAlertRules,
  jobDashboard,
  jsonMetrics,
  listAlertEvents,
  listAlertRules,
  logsToCsv,
  recordHttp,
  renderPrometheus,
  updateAlertRule,
} from "./observability.js";
import { ERP_ADAPTERS, parseErpPayload, type ErpVendor } from "./erpAdapters.js";
import {
  DEVICE_PROTOCOLS,
  createDeviceRule,
  deleteDeviceRule,
  ingestDeviceEvent,
  listDeviceEvents,
  listDeviceRules,
  renderTemplateWithData,
  updateDeviceRule,
  type DeviceEventInput,
} from "./deviceTriggers.js";
import {
  aclAllows,
  addAclRule,
  addGovernanceNotification,
  checkinTemplate,
  checkoutTemplate,
  ensureNotLockedByOther,
  getTemplateLock,
  GovernanceError,
  listAclRules,
  listGovernanceNotifications,
  listTemplateEnvironments,
  listTemplateReviews,
  promoteTemplate,
  recordTemplateReview,
  removeAclRule,
  type DeployEnvironment,
} from "./governance.js";

export interface AppOptions {
  token: string;
  /** Optional second token that may only call read routes. */
  readonlyToken?: string;
  /** Optional static bearer token per governance role (designer/reviewer/...). */
  roleTokens?: Partial<Record<ServerRole, string>>;
  /** Optional dedicated password accepted as electronic-signature second confirmation. */
  signPassword?: string;
  version: string;
  printers: Printers;
  db: Db;
  /** Enterprise SSO (OIDC / LDAP), sessions and local-token shutoff. */
  sso?: SsoConfig;
  /** Origins allowed to call the API from a browser. The desktop shell's
   *  webview origin is `http://tauri.localhost`; a server-served designer is
   *  same-origin and sends no Origin header, which CORS leaves alone. `*`
   *  lets any origin in — the bearer token stays the gate either way. */
  corsOrigins?: string[] | "*";
  /** Directory used by the backup routes (default: ./backups). */
  backupDir?: string;
  /** When true, cluster/backup routes require an X-LWLabel-Tenant header. */
  requireTenant?: boolean;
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
  payloadHash: z.string(),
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
  templateId: z.string().optional(),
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
  role: z.string(),
  actor: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  detail: z.string().nullable(),
  prevHash: z.string().nullable(),
  hash: z.string().nullable(),
});

const auditRoutes = {
  list: createRoute({
    method: "get",
    operationId: "listAuditLog",
    path: "/audit",
    summary: "Recent write operations, newest first (auditor/admin token only)",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        limit: z.string().regex(/^\d+$/, "must be a number").optional(),
        action: z.string().optional(),
        targetType: z.string().optional(),
        targetId: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      }),
    },
    responses: {
      200: json(z.object({ entries: z.array(auditEntrySchema), total: z.number().int() }), "One page of audit entries, newest first"),
      403: json(toolErrorSchema, "A read-only token cannot read the audit log"),
      ...refusals,
    },
  }),
};

const signatureSchema = z.object({
  id: z.number().int(),
  ts: z.string(),
  actor: z.string(),
  role: z.string(),
  meaning: z.string(),
  reason: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  targetHash: z.string(),
  signatureHash: z.string(),
});

const retentionSettingsSchema = z.object({
  auditDays: z.number().int(),
  printDays: z.number().int(),
  signatureDays: z.number().int(),
  updatedAt: z.string(),
  updatedBy: z.string(),
});

const retentionPreviewSchema = z.object({
  settings: retentionSettingsSchema,
  cutoffs: z.object({ audit: z.string(), print: z.string(), signatures: z.string() }),
  auditRows: z.number().int(),
  printJobs: z.number().int(),
  signatures: z.number().int(),
});

const complianceRoutes = {
  verify: createRoute({
    method: "get",
    operationId: "verifyAuditChain",
    path: "/compliance/audit/verify",
    summary: "Recompute the append-only audit hash chain",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(
        z.object({
          ok: z.boolean(),
          total: z.number().int(),
          chained: z.number().int(),
          legacy: z.number().int(),
          lastHash: z.string().nullable(),
          anchor: z.string().nullable(),
          brokenAt: z.number().int().nullable(),
          reason: z.string().nullable(),
        }),
        "Chain verification result",
      ),
      ...refusals,
    },
  }),
  retentionGet: createRoute({
    method: "get",
    operationId: "getRetentionPolicy",
    path: "/compliance/retention",
    summary: "Retention policy and how many rows are currently eligible for pruning",
    security: [{ bearerAuth: [] }],
    responses: { 200: json(retentionPreviewSchema, "Policy and eligible row counts"), ...refusals },
  }),
  retentionSet: createRoute({
    method: "put",
    operationId: "setRetentionPolicy",
    path: "/compliance/retention",
    summary: "Update audit/print/signature retention windows in days",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody({ auditDays: z.number().int(), printDays: z.number().int(), signatureDays: z.number().int() }, "request"),
          "request",
        ),
        required: true,
      },
    },
    responses: { 200: json(retentionPreviewSchema, "Updated policy and eligible row counts"), ...refusals },
  }),
  retentionApply: createRoute({
    method: "post",
    operationId: "applyRetentionPolicy",
    path: "/compliance/retention/apply",
    summary: "Prune rows older than the retention windows (dryRun previews without deleting)",
    security: [{ bearerAuth: [] }],
    request: {
      body: { ...json(strictBody({ dryRun: z.boolean().optional() }, "request"), "request"), required: true },
    },
    responses: {
      200: json(
        z.object({
          dryRun: z.boolean(),
          deleted: z.object({ auditRows: z.number().int(), printJobs: z.number().int(), signatures: z.number().int() }).nullable(),
          preview: retentionPreviewSchema,
        }),
        "Prune result or dry-run preview",
      ),
      ...refusals,
    },
  }),
  signaturesList: createRoute({
    method: "get",
    operationId: "listSignatures",
    path: "/signatures",
    summary: "Electronic signatures (evidence only; not a legal certification)",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        targetType: z.string().optional(),
        targetId: z.string().optional(),
        limit: z.string().regex(/^\d+$/, "must be a number").optional(),
      }),
    },
    responses: { 200: json(z.object({ signatures: z.array(signatureSchema) }), "Newest first"), ...refusals },
  }),
  signatureCreate: createRoute({
    method: "post",
    operationId: "recordSignature",
    path: "/signatures",
    summary: "Record an electronic signature after re-confirming the token or signing password",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody(
            {
              meaning: z.string().min(1),
              reason: z.string().min(2),
              targetType: z.string().min(1),
              targetId: z.string().min(1),
              targetHash: z.string().optional(),
              confirmation: z.string().min(1),
            },
            "request",
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: {
      200: json(signatureSchema, "The recorded signature"),
      403: json(toolErrorSchema, "Second confirmation failed or audit:sign permission is missing"),
      ...refusals,
    },
  }),
};

const apiTokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  permissions: z.array(z.string()),
  prefix: z.string(),
  expiresAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
  createdBy: z.string(),
});

const aclRuleSchema = z.object({
  id: z.number().int(),
  resourceType: z.enum(["folder", "template"]),
  resourceId: z.string(),
  principal: z.string(),
  permission: z.enum(["read", "write", "review"]),
  createdAt: z.string(),
});

const templateLockSchema = z.object({
  templateId: z.string(),
  holder: z.string(),
  note: z.string().nullable(),
  createdAt: z.string(),
});

const templateReviewSchema = z.object({
  id: z.number().int(),
  templateId: z.string(),
  version: z.number().int(),
  action: z.enum(["submit", "approve", "reject"]),
  actor: z.string(),
  role: z.string(),
  note: z.string().nullable(),
  createdAt: z.string(),
});

const templateEnvironmentSchema = z.object({
  templateId: z.string(),
  environment: z.enum(["dev", "qa", "prod"]),
  version: z.number().int(),
  promotedBy: z.string(),
  promotedAt: z.string(),
});

const governanceNotificationSchema = z.object({
  id: z.number().int(),
  ts: z.string(),
  actor: z.string(),
  role: z.string(),
  event: z.string(),
  templateId: z.string().nullable(),
  version: z.number().int().nullable(),
  detail: z.string(),
});

const tokenIdParams = z.object({ tokenId: z.string() });
const aclIdParams = z.object({ ruleId: z.string().regex(/^\d+$/, "must be a number") });

const governanceRoutes = {
  notifications: createRoute({
    method: "get",
    operationId: "listGovernanceNotifications",
    path: "/governance/notifications",
    summary: "Review/publish/promotion notification feed for template governance",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        templateId: z.string().optional(),
        limit: z.string().regex(/^\d+$/, "must be a number").optional(),
      }),
    },
    responses: { 200: json(z.object({ notifications: z.array(governanceNotificationSchema) }), "Newest first"), ...refusals },
  }),
  roles: createRoute({
    method: "get",
    operationId: "listGovernanceRoles",
    path: "/governance/roles",
    summary: "Role capability matrix and active static token roles",
    security: [{ bearerAuth: [] }],
    responses: {
      200: json(
        z.object({
          roles: z.array(z.object({ role: z.string(), permissions: z.array(z.string()) })),
          permissions: z.array(z.string()),
          configuredTokens: z.array(z.string()),
        }),
        "Roles and their permissions",
      ),
      ...refusals,
    },
  }),
  aclList: createRoute({
    method: "get",
    operationId: "listAclRules",
    path: "/governance/acl",
    summary: "Folder and template access-control rules",
    security: [{ bearerAuth: [] }],
    responses: { 200: json(z.object({ rules: z.array(aclRuleSchema) }), "All ACL rules"), ...refusals },
  }),
  aclAdd: createRoute({
    method: "post",
    operationId: "addAclRule",
    path: "/governance/acl",
    summary: "Allow a role or user on a folder/template (explicit allow list)",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody(
            {
              resourceType: z.enum(["folder", "template"]),
              resourceId: z.string().min(1),
              principal: z.string().min(1),
              permission: z.enum(["read", "write", "review"]),
            },
            "request",
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: { 200: json(aclRuleSchema, "The stored rule"), ...refusals },
  }),
  aclRemove: createRoute({
    method: "delete",
    operationId: "removeAclRule",
    path: "/governance/acl/{ruleId}",
    summary: "Delete an ACL rule",
    security: [{ bearerAuth: [] }],
    request: { params: aclIdParams },
    responses: { 200: json(z.object({ removed: z.boolean() }), "Whether a rule was removed"), ...refusals },
  }),
  tokensList: createRoute({
    method: "get",
    operationId: "listApiTokens",
    path: "/api-tokens",
    summary: "Server-issued API tokens (never includes the secret value)",
    security: [{ bearerAuth: [] }],
    responses: { 200: json(z.object({ tokens: z.array(apiTokenSchema) }), "Tokens newest first"), ...refusals },
  }),
  tokensCreate: createRoute({
    method: "post",
    operationId: "createApiToken",
    path: "/api-tokens",
    summary: "Mint a scoped, expiring API token; the plaintext is shown once",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        ...json(
          strictBody(
            {
              name: z.string().min(1),
              role: z.enum(["admin", "viewer", "designer", "reviewer", "operator", "auditor"]),
              scopes: z.array(z.string()).optional(),
              expiresAt: z.string().nullable().optional(),
            },
            "request",
          ),
          "request",
        ),
        required: true,
      },
    },
    responses: { 200: json(z.object({ token: z.string(), record: apiTokenSchema }), "Plaintext token and record"), ...refusals },
  }),
  tokenRotate: createRoute({
    method: "post",
    operationId: "rotateApiToken",
    path: "/api-tokens/{tokenId}/rotate",
    summary: "Replace an API token secret (old secret stops working immediately)",
    security: [{ bearerAuth: [] }],
    request: {
      params: tokenIdParams,
      body: { ...json(strictBody({ expiresAt: z.string().nullable().optional() }, "request"), "request"), required: true },
    },
    responses: { 200: json(z.object({ token: z.string(), record: apiTokenSchema }), "New plaintext token and record"), ...refusals },
  }),
  tokenRevoke: createRoute({
    method: "delete",
    operationId: "revokeApiToken",
    path: "/api-tokens/{tokenId}",
    summary: "Revoke an API token immediately",
    security: [{ bearerAuth: [] }],
    request: { params: tokenIdParams },
    responses: { 200: json(apiTokenSchema, "The revoked token record"), ...refusals },
  }),
  lock: createRoute({
    method: "get",
    operationId: "getTemplateLock",
    path: "/templates/{id}/lock",
    summary: "Current checkout state of a template",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: { 200: json(z.object({ lock: templateLockSchema.nullable() }), "The active lock or null"), ...refusals },
  }),
  checkout: createRoute({
    method: "post",
    operationId: "checkoutTemplate",
    path: "/templates/{id}/checkout",
    summary: "Check a template out for exclusive editing",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: { ...json(strictBody({ note: z.string().optional() }, "request"), "request"), required: true },
    },
    responses: { 200: json(templateLockSchema, "The lock"), ...refusals },
  }),
  checkin: createRoute({
    method: "post",
    operationId: "checkinTemplate",
    path: "/templates/{id}/checkin",
    summary: "Release a template checkout (force releases anyone's lock)",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: { ...json(strictBody({ force: z.boolean().optional() }, "request"), "request"), required: true },
    },
    responses: { 200: json(z.object({ released: z.boolean() }), "Whether a lock was released"), ...refusals },
  }),
  reviews: createRoute({
    method: "get",
    operationId: "listTemplateReviews",
    path: "/templates/{id}/reviews",
    summary: "Immutable review event history for a template",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: { 200: json(z.object({ reviews: z.array(templateReviewSchema) }), "Newest first"), ...refusals },
  }),
  environments: createRoute({
    method: "get",
    operationId: "listTemplateEnvironments",
    path: "/templates/{id}/environments",
    summary: "Dev/QA/prod promotion state of a template",
    security: [{ bearerAuth: [] }],
    request: { params: idParams },
    responses: { 200: json(z.object({ environments: z.array(templateEnvironmentSchema) }), "Promoted environments"), ...refusals },
  }),
  promote: createRoute({
    method: "post",
    operationId: "promoteTemplate",
    path: "/templates/{id}/promote",
    summary: "Promote a version to dev, qa or prod (QA before prod; prod needs approval)",
    security: [{ bearerAuth: [] }],
    request: {
      params: idParams,
      body: {
        ...json(strictBody({ environment: z.enum(["dev", "qa", "prod"]), version: z.number().int().positive().optional() }, "request"), "request"),
        required: true,
      },
    },
    responses: { 200: json(templateEnvironmentSchema, "The environment record"), ...refusals },
  }),
};

/** The app without a listener, so tests drive it through `app.request()`. */
export function createApp({
  token,
  readonlyToken,
  roleTokens,
  signPassword,
  version,
  printers,
  db,
  corsOrigins = [...DEFAULT_CORS_ORIGINS],
  sso,
  backupDir = "backups",
  requireTenant = false,
}: AppOptions) {
  if (token === "") throw new Error("the bearer token must not be empty");
  if (readonlyToken === "") throw new Error("the read-only token must not be empty when set");
  if (readonlyToken && readonlyToken === token) throw new Error("the read-only token must differ from the admin token");
  for (const [role, value] of Object.entries(roleTokens ?? {})) {
    if (!isServerRole(role)) throw new Error(`unknown role token role: ${role}`);
    if (value === "") throw new Error(`the role token for ${role} must not be empty`);
    if (value === token || (readonlyToken && value === readonlyToken)) throw new Error(`the role token for ${role} must differ from existing tokens`);
  }
  const audit = (role: ServerRole, action: string, targetType: string, targetId?: string | null, detail?: string | null, actor?: string | null) =>
    recordAudit(db, { role, actor, action, targetType, targetId, detail });
  const app = new OpenAPIHono<ServerEnv>({
    defaultHook: (result, c) => (result.success ? undefined : c.json(schemaToolError(result.error, "body"), 400)),
  }).basePath("/api/v1");
  const metrics = createMetricsRegistry();
  app.use("*", async (c, next) => {
    const started = Date.now();
    await next();
    recordHttp(metrics, c.res.status, Date.now() - started, routePath(c, -1) || c.req.path);
  });

  // Before the token gate, so a preflight (which carries no Authorization)
  // gets its answer instead of a 401.
  app.use(
    "*",
    cors({
      origin: (origin) => (corsOrigins === "*" ? origin : corsOrigins.includes(origin) ? origin : undefined),
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type"],
      credentials: true,
      maxAge: 600,
    }),
  );

  // Hono and the validator answer in plain text, so every refusal is mapped to the ToolError shape.
  app.onError((err, c) => {
    if (err instanceof TemplateError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : 409);
    if (err instanceof GovernanceError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : err.code === "invalid" ? 400 : 409);
    if (err instanceof ApiTokenError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : err.code === "invalid" ? 400 : 409);
    if (err instanceof ComplianceError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : err.code === "invalid" ? 400 : 409);
    if (err instanceof PackagingError) return c.json(toolError(err.message), err.code === "not_found" ? 404 : err.code === "invalid" ? 400 : 409);
    if (err instanceof HTTPException) return c.json(toolError(err.message || "request refused"), err.status);
    process.stderr.write(`${err.stack ?? err.message}\n`);
    return c.json(toolError("internal error"), 500);
  });
  app.notFound(noSuchRoute);

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", { type: "http", scheme: "bearer" });
  app.doc31("/openapi.json", { openapi: "3.1.0", info: { title: "LWLabel server", version } });
  app.openapi(routes.health, (c) => c.json({ ok: true as const, version }, 200));

  // ── Enterprise SSO (public routes, registered before the token gate) ──────
  const oidcStates = new OidcStateStore();
  const loginLimiter = createFailureLimiter(10, 5 * 60_000);
  const sessionTtl = sso?.sessionTtlMinutes ?? 480;
  const clientKey = (c: Context) => {
    const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    return `login:${forwarded || c.req.header("x-real-ip") || "unknown"}`;
  };
  const cookieHeader = (c: Context, value: string, maxAgeSec: number) => {
    const secure = c.req.url.startsWith("https://") || c.req.header("x-forwarded-proto") === "https";
    return `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
  };
  const sessionResponse = (c: Context, created: ReturnType<typeof createSession>) => {
    const maxAge = Math.max(1, Math.floor((Date.parse(created.session.expiresAt) - Date.now()) / 1000));
    c.header("Set-Cookie", cookieHeader(c, created.token, maxAge));
    return c.json(
      {
        ok: true as const,
        token: created.token,
        actor: created.session.actor,
        role: created.session.role,
        groups: created.session.groups,
        provider: created.session.provider,
        sessionId: created.session.id,
        expiresAt: created.session.expiresAt,
      },
      200,
    );
  };
  const publicConfig = sso ?? {};

  app.get("/auth/providers", (c) =>
    c.json({
      providers: {
        ldap: Boolean(publicConfig.ldap),
        oidc: Boolean(publicConfig.oidc),
        localTokens: !publicConfig.disableLocalAuth,
        sessions: true,
      },
      sessionTtlMinutes: sessionTtl,
    }),
  );

  app.post("/auth/login/ldap", async (c) => {
    const ldap = publicConfig.ldap;
    if (!ldap) return c.json(toolError("LDAP login is not configured"), 404);
    const key = clientKey(c);
    const retryAfter = loginLimiter.retryAfter(key);
    if (retryAfter > 0) {
      c.header("Retry-After", String(retryAfter));
      return c.json(toolError("too many failed login attempts; try again later"), 429);
    }
    const body = (await c.req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
    const username = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (username.trim() === "" || password === "") return c.json(toolError("username and password are required"), 400);
    const result = await authenticateLdap(ldap, username, password);
    if (!result.ok || !result.role) {
      loginLimiter.fail(key);
      audit("viewer", "auth.login.failure", "user", username.trim(), JSON.stringify({ provider: "ldap", reason: result.error ?? "invalid credentials" }), username.trim());
      return c.json(toolError("invalid credentials"), 401);
    }
    loginLimiter.reset(key);
    const created = createSession(db, {
      actor: result.actor ?? username.trim(),
      role: result.role,
      provider: "ldap",
      subject: result.dn ?? null,
      groups: result.groups ?? [],
      ttlMinutes: sessionTtl,
    });
    audit(created.session.role, "auth.login.success", "session", created.session.id, JSON.stringify({ provider: "ldap", groups: created.session.groups }), created.session.actor);
    return sessionResponse(c, created);
  });

  app.get("/auth/oidc/login", async (c) => {
    const oidc = publicConfig.oidc;
    if (!oidc) return c.json(toolError("OIDC login is not configured"), 404);
    const format = c.req.query("format") === "json" ? "json" : "redirect";
    const requested = c.req.query("returnTo") ?? "";
    const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : (oidc.postLoginRedirect ?? "/");
    try {
      const { authorizeUrl, state } = await buildOidcAuthorizeUrl(oidc, oidcStates, { format, returnTo });
      if (format === "json") return c.json({ authorizeUrl, state });
      return c.redirect(authorizeUrl, 302);
    } catch (error) {
      const message = error instanceof Error ? error.message : "OIDC discovery failed";
      audit("viewer", "auth.login.failure", "user", "oidc", JSON.stringify({ provider: "oidc", reason: message }), "oidc-user");
      return c.json(toolError(message), 502);
    }
  });

  app.get("/auth/oidc/callback", async (c) => {
    const oidc = publicConfig.oidc;
    if (!oidc) return c.json(toolError("OIDC login is not configured"), 404);
    const code = c.req.query("code") ?? "";
    const state = c.req.query("state") ?? "";
    const providerError = c.req.query("error");
    const fail = (message: string) => {
      audit("viewer", "auth.login.failure", "user", "oidc", JSON.stringify({ provider: "oidc", reason: message }), "oidc-user");
      return c.json(toolError(message), 401);
    };
    if (providerError) return fail(`provider error: ${providerError}`);
    if (!code || !state) return fail("missing code or state");
    const result = await completeOidcLogin(oidc, oidcStates, { code, state });
    if (!result.ok || !result.role) return fail(result.error ?? "OIDC login failed");
    const created = createSession(db, {
      actor: result.actor ?? "oidc-user",
      role: result.role,
      provider: "oidc",
      subject: result.subject ?? null,
      groups: result.groups ?? [],
      ttlMinutes: sessionTtl,
    });
    audit(created.session.role, "auth.login.success", "session", created.session.id, JSON.stringify({ provider: "oidc", groups: created.session.groups }), created.session.actor);
    if (result.format === "json") return sessionResponse(c, created);
    const maxAge = Math.max(1, Math.floor((Date.parse(created.session.expiresAt) - Date.now()) / 1000));
    c.header("Set-Cookie", cookieHeader(c, created.token, maxAge));
    return c.redirect(result.returnTo && result.returnTo.startsWith("/") && !result.returnTo.startsWith("//") ? result.returnTo : "/", 302);
  });

  // Registered after the public routes, so they alone answer without a token.
  app.use("*", requireToken(token, readonlyToken, { db, sso, ...(roleTokens ? { roleTokens } : {}) }));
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

  // ── Authenticated session routes ──────────────────────────────────────────
  app.get("/auth/me", (c) =>
    c.json({
      actor: c.get("actor"),
      role: c.get("role"),
      permissions: c.get("permissions"),
      provider: c.get("authProvider"),
      sessionId: c.get("sessionId"),
      tokenId: c.get("tokenId"),
    }),
  );
  app.post("/auth/logout", (c) => {
    const sessionId = c.get("sessionId");
    const actor = c.get("actor");
    let revoked = false;
    if (sessionId) revoked = revokeSession(db, sessionId);
    else {
      const bearer = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "")?.[1]?.trim();
      if (bearer) revoked = revokeSessionByToken(db, bearer);
    }
    audit(c.get("role"), "auth.logout", "session", sessionId ?? "local", JSON.stringify({ revoked, provider: c.get("authProvider") }), actor);
    c.header("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    return c.json({ ok: true as const, revoked });
  });
  app.get("/auth/sessions", (c) => {
    requirePermission(c, "governance:manage");
    const includeInactive = c.req.query("all") === "1";
    const sessions = listSessions(db, { includeInactive });
    return c.json({ sessions });
  });
  app.delete("/auth/sessions/:id", (c) => {
    requirePermission(c, "governance:manage");
    const id = c.req.param("id");
    const revoked = revokeSession(db, id);
    if (!revoked) return c.json(toolError("session not found or already revoked"), 404);
    audit(c.get("role"), "auth.session.revoke", "session", id, null, c.get("actor"));
    return c.json({ ok: true as const, revoked: true });
  });

  const tokenActor = (c: Context<ServerEnv>) => c.get("actor");
  const aclSubject = (c: Context<ServerEnv>) => ({
    role: c.get("role"),
    actor: c.req.header("x-lwlabel-actor") ?? c.get("actor"),
  });
  const denyAcl = (permission: string): never => {
    throw new HTTPException(403, { message: `access denied by template ACL (${permission})` });
  };
  const requireAcl = (c: Context<ServerEnv>, templateId: string, folder: string | null | undefined, permission: "read" | "write" | "review") => {
    if (!aclAllows(db, aclSubject(c), { templateId, ...(folder !== undefined && folder !== null ? { folder } : {}) }, permission)) {
      denyAcl(permission);
    }
  };
  const requireAnyPermission = (c: Context<ServerEnv>, permissions: Permission[]) => {
    if (!permissions.some((permission) => authCan(c, permission))) {
      throw new HTTPException(403, { message: `one of these permissions is required: ${permissions.join(", ")}` });
    }
  };
  const requireTemplateReadable = (c: Context<ServerEnv>, id: string) => {
    const found = getTemplateWithCurrent(db, id);
    requireAcl(c, found.template.id, found.template.folder, "read");
    return found;
  };
  const emitGovernanceNotification = (
    c: Context<ServerEnv>,
    event: string,
    templateId: string,
    version: number | null,
    detail: string,
  ) => {
    addGovernanceNotification(db, {
      actor: tokenActor(c),
      role: c.get("role"),
      event,
      templateId,
      version,
      detail,
    });
  };

  app.openapi(templateRoutes.list, (c) => {
    requirePermission(c, "template:read");
    const { folder, q, status } = c.req.valid("query");
    const subject = aclSubject(c);
    const visible = listTemplates(db, { folder, q, status }).filter((template) =>
      aclAllows(db, subject, { templateId: template.id, folder: template.folder }, "read"),
    );
    return c.json({ templates: visible }, 200);
  });
  app.openapi(templateRoutes.create, (c) => {
    requirePermission(c, "template:write");
    const input = canonicalTemplateInput(c.req.valid("json"));
    if (!input) return c.json(toolError("designFile must be a valid LWLabel label design"), 400);
    if (!aclAllows(db, aclSubject(c), { folder: input.folder ?? "/" }, "write")) denyAcl("write");
    const made = createTemplate(db, input);
    audit(c.get("role"), "template.create", "template", made.id, made.name, tokenActor(c));
    emitGovernanceNotification(c, "governance.template.created", made.id, made.currentVersion, `${made.name} · notification`);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.detail, (c) => c.json(requireTemplateReadable(c, c.req.valid("param").id), 200));
  app.openapi(templateRoutes.patch, (c) => {
    requirePermission(c, "template:write");
    const { id } = c.req.valid("param");
    const patch = c.req.valid("json");
    const before = getTemplateWithCurrent(db, id).template;
    ensureNotLockedByOther(db, id, tokenActor(c));
    requireAcl(c, id, before.folder, "write");
    if (patch.folder !== undefined && patch.folder !== before.folder) {
      if (!aclAllows(db, aclSubject(c), { folder: patch.folder }, "write")) denyAcl("write");
    }
    const made = updateTemplate(db, id, patch);
    audit(c.get("role"), "template.update", "template", id, JSON.stringify(patch), tokenActor(c));
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.remove, (c) => {
    requirePermission(c, "template:write");
    const { id } = c.req.valid("param");
    const before = getTemplateWithCurrent(db, id).template;
    requireAcl(c, id, before.folder, "write");
    const made = archiveTemplate(db, id);
    audit(c.get("role"), "template.archive", "template", made.id, made.name, tokenActor(c));
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.versions, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    requireTemplateReadable(c, id);
    return c.json({ versions: listVersions(db, id) }, 200);
  });
  app.openapi(templateRoutes.addVersion, (c) => {
    requirePermission(c, "template:write");
    const { id } = c.req.valid("param");
    const input = canonicalTemplateInput(c.req.valid("json"));
    if (!input) return c.json(toolError("designFile must be a valid LWLabel label design"), 400);
    const before = requireTemplateReadable(c, id).template;
    ensureNotLockedByOther(db, id, tokenActor(c));
    requireAcl(c, id, before.folder, "write");
    const made = addVersion(db, id, input);
    audit(c.get("role"), "template.version", "template", id, `v${made.version}${input.note ? `: ${input.note}` : ""}`, input.author ?? tokenActor(c));
    emitGovernanceNotification(c, "governance.template.version", id, made.version, `${input.author ?? tokenActor(c)} saved v${made.version}`);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.versionDetail, (c) => {
    requirePermission(c, "template:read");
    const { id, version } = c.req.valid("param");
    requireTemplateReadable(c, id);
    return c.json(getVersion(db, id, versionOf(version)), 200);
  });
  app.openapi(templateRoutes.rollback, (c) => {
    requirePermission(c, "template:rollback");
    const { id, version } = c.req.valid("param");
    const before = requireTemplateReadable(c, id).template;
    ensureNotLockedByOther(db, id, tokenActor(c));
    requireAcl(c, id, before.folder, "write");
    const made = rollback(db, id, versionOf(version));
    audit(c.get("role"), "template.rollback", "template", id, `to v${versionOf(version)} as v${made.version}`, tokenActor(c));
    emitGovernanceNotification(c, "governance.template.rollback", id, made.version, `rolled back to v${versionOf(version)} as v${made.version}`);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.publish, (c) => {
    requirePermission(c, "template:publish");
    const { id } = c.req.valid("param");
    const found = requireTemplateReadable(c, id);
    const before = found.template;
    requireAcl(c, id, before.folder, "review");
    const role = c.get("role");
    if (role !== "admin") {
      if (before.status !== "approved") {
        return c.json(toolError("non-admin publish requires an approved template with a second-person approval"), 409);
      }
      const approval = listTemplateReviews(db, id).find(
        (event) => event.version === before.currentVersion && event.action === "approve" && event.actor !== tokenActor(c),
      );
      if (!approval) {
        return c.json(toolError("two-person review required: another reviewer must approve before publishing"), 409);
      }
    }
    const made = publishTemplate(db, id);
    audit(role, "template.publish", "template", made.id, made.name, tokenActor(c));
    emitGovernanceNotification(c, "governance.template.published", made.id, made.currentVersion, `published by ${tokenActor(c)}`);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.variants, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    const found = requireTemplateReadable(c, id);
    const variants = listVariants(db, id).filter((variant) =>
      aclAllows(db, aclSubject(c), { templateId: variant.id, folder: variant.folder }, "read"),
    );
    return c.json({ group: found.template.variantGroup ?? found.template.id, variants }, 200);
  });
  app.openapi(templateRoutes.diff, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    const { from, to } = c.req.valid("query");
    requireTemplateReadable(c, id);
    return c.json({ diff: diffVersions(db, id, versionOf(from), versionOf(to)) }, 200);
  });
  app.openapi(templateRoutes.review, (c) => {
    const { id } = c.req.valid("param");
    const { action, actor, note } = c.req.valid("json");
    const before = requireTemplateReadable(c, id).template;
    if (action === "submit") {
      requirePermission(c, "template:write");
      requireAcl(c, id, before.folder, "write");
    } else {
      requirePermission(c, "template:review");
      requireAcl(c, id, before.folder, "review");
    }
    const reviewer = tokenActor(c);
    if (action === "approve" && c.get("role") !== "admin") {
      const priorSubmit = listTemplateReviews(db, id).find(
        (event) => event.version === before.currentVersion && event.action === "submit",
      );
      const submitter = priorSubmit?.actor ?? null;
      if (submitter && submitter === reviewer) {
        return c.json(toolError("two-person review required: the submitter cannot approve their own template"), 409);
      }
    }
    const made = reviewTemplate(db, id, action);
    const trimmed = note?.trim();
    if (trimmed) addComment(db, id, { body: trimmed, author: actor ?? reviewer, version: made.currentVersion });
    recordTemplateReview(db, {
      templateId: id,
      version: made.currentVersion,
      action,
      actor: reviewer,
      role: c.get("role"),
      note: trimmed ?? null,
    });
    audit(c.get("role"), `template.${action}`, "template", id, trimmed || made.name, reviewer);
    emitGovernanceNotification(
      c,
      `governance.template.review.${action}`,
      id,
      made.currentVersion,
      `${reviewer} ${action} → ${made.status}`,
    );
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.comments, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    requireTemplateReadable(c, id);
    return c.json({ comments: listComments(db, id) }, 200);
  });
  app.openapi(templateRoutes.addComment, (c) => {
    requireAnyPermission(c, ["template:write", "template:review"]);
    const { id } = c.req.valid("param");
    const before = requireTemplateReadable(c, id).template;
    requireAcl(c, id, before.folder, "write");
    const input = c.req.valid("json");
    const made = addComment(db, id, input);
    audit(c.get("role"), "template.comment", "template", id, `v${made.version ?? "?"}: ${made.body.slice(0, 120)}`, made.author);
    return c.json(made, 200);
  });
  app.openapi(templateRoutes.resolveComment, (c) => {
    requireAnyPermission(c, ["template:write", "template:review"]);
    const { id, commentId } = c.req.valid("param");
    const before = requireTemplateReadable(c, id).template;
    requireAcl(c, id, before.folder, "write");
    const { resolved } = c.req.valid("json");
    const made = setCommentResolved(db, id, Number(commentId), resolved);
    audit(c.get("role"), "template.comment.resolve", "template", id, `${resolved ? "resolved" : "reopened"} #${made.id}`, tokenActor(c));
    return c.json(made, 200);
  });

  // ---- governance: roles, ACL, API tokens, checkouts, review history, env promotion ----
  app.openapi(governanceRoutes.notifications, (c) => {
    requirePermission(c, "template:read");
    const { templateId, limit } = c.req.valid("query");
    return c.json(
      {
        notifications: listGovernanceNotifications(db, {
          ...(templateId ? { templateId } : {}),
          ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        }),
      },
      200,
    );
  });
  app.openapi(governanceRoutes.roles, (c) => {
    requireAnyPermission(c, ["governance:manage", "audit:read"]);
    const roles = (Object.keys(ROLE_PERMISSIONS) as ServerRole[]).map((role) => ({ role, permissions: [...ROLE_PERMISSIONS[role]] }));
    const configured: string[] = ["admin", ...(readonlyToken ? ["viewer"] : []), ...Object.keys(roleTokens ?? {}).filter(isServerRole)];
    return c.json({ roles, permissions: [...ALL_PERMISSIONS], configuredTokens: [...new Set(configured)] }, 200);
  });
  app.openapi(governanceRoutes.aclList, (c) => {
    requirePermission(c, "acl:manage");
    return c.json({ rules: listAclRules(db) }, 200);
  });
  app.openapi(governanceRoutes.aclAdd, (c) => {
    requirePermission(c, "acl:manage");
    const input = c.req.valid("json");
    const rule = addAclRule(db, input);
    audit(c.get("role"), "governance.acl.add", "acl_rule", String(rule.id), `${rule.resourceType}:${rule.resourceId} ${rule.principal} ${rule.permission}`, tokenActor(c));
    return c.json(rule, 200);
  });
  app.openapi(governanceRoutes.aclRemove, (c) => {
    requirePermission(c, "acl:manage");
    const id = Number.parseInt(c.req.valid("param").ruleId, 10);
    const removed = removeAclRule(db, id);
    audit(c.get("role"), "governance.acl.remove", "acl_rule", String(id), removed ? "removed" : "not found", tokenActor(c));
    return c.json({ removed }, 200);
  });
  app.openapi(governanceRoutes.tokensList, (c) => {
    requirePermission(c, "token:manage");
    return c.json({ tokens: listApiTokens(db) }, 200);
  });
  app.openapi(governanceRoutes.tokensCreate, (c) => {
    requirePermission(c, "token:manage");
    const { name, role, scopes, expiresAt } = c.req.valid("json");
    if (role === "admin" && c.get("role") !== "admin") {
      throw new HTTPException(403, { message: "only the admin credential can mint another admin token" });
    }
    const made = createApiToken(db, {
      name,
      role,
      ...(scopes === undefined ? {} : { scopes }),
      ...(expiresAt === undefined ? {} : { expiresAt }),
      createdBy: tokenActor(c),
    });
    audit(c.get("role"), "governance.token.create", "api_token", made.record.id, `${made.record.name} · ${made.record.role} · ${made.record.permissions.join(",")}`, tokenActor(c));
    return c.json({ token: made.token, record: made.record }, 200);
  });
  app.openapi(governanceRoutes.tokenRotate, (c) => {
    requirePermission(c, "token:manage");
    const { tokenId } = c.req.valid("param");
    const existing = listApiTokens(db).find((token) => token.id === tokenId);
    if (!existing) throw new HTTPException(404, { message: `no API token with id ${tokenId}` });
    if (existing.role === "admin" && c.get("role") !== "admin") {
      throw new HTTPException(403, { message: "only the admin credential can rotate an admin token" });
    }
    const { expiresAt } = c.req.valid("json");
    const made = rotateApiToken(db, tokenId, expiresAt);
    audit(c.get("role"), "governance.token.rotate", "api_token", tokenId, `${made.record.name} · rotated`, tokenActor(c));
    return c.json({ token: made.token, record: made.record }, 200);
  });
  app.openapi(governanceRoutes.tokenRevoke, (c) => {
    requirePermission(c, "token:manage");
    const { tokenId } = c.req.valid("param");
    const existing = listApiTokens(db).find((token) => token.id === tokenId);
    if (!existing) throw new HTTPException(404, { message: `no API token with id ${tokenId}` });
    if (existing.role === "admin" && c.get("role") !== "admin") {
      throw new HTTPException(403, { message: "only the admin credential can revoke an admin token" });
    }
    const record = revokeApiToken(db, tokenId);
    audit(c.get("role"), "governance.token.revoke", "api_token", tokenId, record.name, tokenActor(c));
    return c.json(record, 200);
  });
  app.openapi(governanceRoutes.lock, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    const found = requireTemplateReadable(c, id);
    void found;
    return c.json({ lock: getTemplateLock(db, id) }, 200);
  });
  app.openapi(governanceRoutes.checkout, (c) => {
    requirePermission(c, "template:write");
    const { id } = c.req.valid("param");
    const before = requireTemplateReadable(c, id).template;
    requireAcl(c, id, before.folder, "write");
    const { note } = c.req.valid("json");
    const lock = checkoutTemplate(db, id, tokenActor(c), note ?? null);
    audit(c.get("role"), "template.checkout", "template", id, `${lock.holder}${lock.note ? `: ${lock.note}` : ""}`, tokenActor(c));
    return c.json(lock, 200);
  });
  app.openapi(governanceRoutes.checkin, (c) => {
    const { id } = c.req.valid("param");
    const before = requireTemplateReadable(c, id).template;
    const { force } = c.req.valid("json");
    if (force) {
      requirePermission(c, "governance:manage");
      requireAcl(c, id, before.folder, "write");
    } else {
      requirePermission(c, "template:write");
      requireAcl(c, id, before.folder, "write");
    }
    const released = checkinTemplate(db, id, tokenActor(c), force === true);
    audit(c.get("role"), "template.checkin", "template", id, `${released ? (force ? "force-released" : "released") : "no lock"}`, tokenActor(c));
    return c.json({ released }, 200);
  });
  app.openapi(governanceRoutes.reviews, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    requireTemplateReadable(c, id);
    return c.json({ reviews: listTemplateReviews(db, id) }, 200);
  });
  app.openapi(governanceRoutes.environments, (c) => {
    requirePermission(c, "template:read");
    const { id } = c.req.valid("param");
    requireTemplateReadable(c, id);
    return c.json({ environments: listTemplateEnvironments(db, id) }, 200);
  });
  app.openapi(governanceRoutes.promote, (c) => {
    const { id } = c.req.valid("param");
    const { environment, version } = c.req.valid("json") as { environment: DeployEnvironment; version?: number };
    const found = requireTemplateReadable(c, id).template;
    if (environment === "prod") {
      requirePermission(c, "template:publish");
      requireAcl(c, id, found.folder, "review");
    } else {
      requireAnyPermission(c, ["governance:manage", "template:write", "template:publish"]);
      requireAcl(c, id, found.folder, "write");
    }
    const targetVersion = version ?? found.currentVersion;
    const promoted = promoteTemplate(db, id, { environment, version: targetVersion, actor: tokenActor(c) });
    audit(c.get("role"), "governance.template.promote", "template", id, `${promoted.environment} ← v${promoted.version}`, tokenActor(c));
    emitGovernanceNotification(c, "governance.template.promoted", id, promoted.version, `${promoted.environment.toUpperCase()} ← v${promoted.version}`);
    return c.json(promoted, 200);
  });

  // The answer leaves out host and port, since a printer is named by id.
  app.openapi(routes.printers, (c) => {
    requirePermission(c, "print:read");
    return c.json({ printers: [...printers.values()].map(({ id, name }) => ({ id, name })) }, 200);
  });
  app.openapi(routes.sendToPrinter, async (c) => {
    requirePermission(c, "print:run");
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
    requirePermission(c, "print:read");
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
    requirePermission(c, "print:read");
    const { from, to, printer, templateId, status, operator, limit, offset } = c.req.valid("query");
    return c.json(
      listJobs(db, {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(printer ? { printer } : {}),
        ...(templateId ? { templateId } : {}),
        ...(status ? { status: status as PrintStatus } : {}),
        ...(operator ? { operator } : {}),
        ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        ...(offset ? { offset: Number.parseInt(offset, 10) } : {}),
      }),
      200,
    );
  });
  app.openapi(printJobRoutes.detail, (c) => {
    requirePermission(c, "print:read");
    const job = getJob(db, c.req.valid("param").id);
    return job ? c.json(job, 200) : c.json(toolError("no such print job"), 404);
  });
  app.openapi(printJobRoutes.reprint, async (c) => {
    requirePermission(c, "print:run");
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
    requirePermission(c, "print:run");
    const made = importLocalJobs(db, c.req.valid("json").rows as LocalJobRow[]);
    audit(c.get("role"), "print.import", "print_job", null, `imported ${made.imported}, skipped ${made.skipped}`);
    return c.json(made, 200);
  });
  app.openapi(auditRoutes.list, (c) => {
    if (c.get("role") === "viewer") {
      throw new HTTPException(403, { message: "only the admin token can read the audit log" });
    }
    requirePermission(c, "audit:read");
    const { limit, action, targetType, targetId, from, to } = c.req.valid("query");
    return c.json(
      listAudit(db, {
        ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        ...(action ? { action } : {}),
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      }),
      200,
    );
  });

  app.openapi(complianceRoutes.verify, (c) => {
    requirePermission(c, "audit:read");
    return c.json(verifyAuditChain(db), 200);
  });
  app.openapi(complianceRoutes.retentionGet, (c) => {
    requirePermission(c, "audit:read");
    return c.json(previewRetention(db), 200);
  });
  app.openapi(complianceRoutes.retentionSet, (c) => {
    requirePermission(c, "governance:manage");
    const input = c.req.valid("json");
    setRetentionSettings(db, { ...input, actor: tokenActor(c) });
    return c.json(previewRetention(db), 200);
  });
  app.openapi(complianceRoutes.retentionApply, (c) => {
    requirePermission(c, "governance:manage");
    const { dryRun } = c.req.valid("json");
    if (dryRun) return c.json({ dryRun: true, deleted: null, preview: previewRetention(db) }, 200);
    const deleted = applyRetention(db, tokenActor(c));
    return c.json({ dryRun: false, deleted, preview: previewRetention(db) }, 200);
  });
  app.openapi(complianceRoutes.signaturesList, (c) => {
    requirePermission(c, "audit:read");
    const { from, to, targetType, targetId, limit } = c.req.valid("query");
    return c.json(
      {
        signatures: listSignatures(db, {
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(targetType ? { targetType } : {}),
          ...(targetId ? { targetId } : {}),
          ...(limit ? { limit: Number.parseInt(limit, 10) } : {}),
        }),
      },
      200,
    );
  });
  app.openapi(complianceRoutes.signatureCreate, (c) => {
    requirePermission(c, "audit:sign");
    const { meaning, reason, targetType, targetId, targetHash, confirmation } = c.req.valid("json");
    if (!verifySignatureConfirmation(c.req.header("authorization"), confirmation, signPassword)) {
      throw new HTTPException(403, { message: "second confirmation failed: re-enter the current token or signing password" });
    }
    const signature = recordSignature(db, {
      actor: tokenActor(c),
      role: c.get("role"),
      meaning,
      reason,
      targetType,
      targetId,
      ...(targetHash ? { targetHash } : {}),
      tokenId: c.get("tokenId"),
    });
    return c.json(signature, 200);
  });
  app.get("/compliance/report", (c) => {
    requirePermission(c, "audit:read");
    const query = c.req.query();
    const type = query.type as ComplianceReportType;
    const format = (query.format ?? "csv") as "csv" | "pdf";
    if (type !== "audit" && type !== "print" && type !== "signatures") {
      return c.json(toolError("type must be audit, print or signatures"), 400);
    }
    if (format !== "csv" && format !== "pdf") return c.json(toolError("format must be csv or pdf"), 400);
    const filter = {
      ...(query.from ? { from: query.from } : {}),
      ...(query.to ? { to: query.to } : {}),
      ...(query.templateId ? { templateId: query.templateId } : {}),
      ...(query.printer ? { printer: query.printer } : {}),
      ...(query.operator ? { operator: query.operator } : {}),
    };
    if (format === "csv") {
      const report = buildComplianceCsv(db, type, filter);
      c.header("Content-Disposition", `attachment; filename="${report.filename}"`);
      return c.body(report.content, 200, { "Content-Type": "text/csv; charset=utf-8" });
    }
    const pdf = buildCompliancePdf(db, type, filter);
    c.header("Content-Disposition", `attachment; filename="lwlabel-${type}-report.pdf"`);
    const buffer = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;
    return c.body(buffer, 200, { "Content-Type": "application/pdf" });
  });
  app.get("/compliance/part11/evidence", (c) => {
    requirePermission(c, "audit:read");
    const format = c.req.query("format") ?? "json";
    if (format !== "json" && format !== "markdown") {
      return c.json(toolError("format must be json or markdown"), 400);
    }
    audit(
      c.get("role"),
      "compliance.part11.export",
      "evidence",
      format,
      `format=${format}`,
      tokenActor(c),
    );
    const bundle = buildPart11Evidence(db, { version });
    if (format === "markdown") {
      c.header("Content-Disposition", 'attachment; filename="lwlabel-part11-evidence.md"');
      return c.body(renderPart11EvidenceMarkdown(bundle), 200, {
        "Content-Type": "text/markdown; charset=utf-8",
        "X-LWLabel-Evidence-SHA256": bundle.integrity.checksum,
      });
    }
    return c.json(bundle, 200);
  });
  app.get("/compliance/validation-template", (c) => {
    requirePermission(c, "audit:read");
    const format = c.req.query("format") ?? "json";
    if (format === "markdown") {
      c.header("Content-Disposition", 'attachment; filename="lwlabel-validation-protocol-template.md"');
      return c.body(VALIDATION_PROTOCOL_TEMPLATE, 200, { "Content-Type": "text/markdown; charset=utf-8" });
    }
    if (format !== "json") return c.json(toolError("format must be json or markdown"), 400);
    return c.json(
      {
        id: VALIDATION_PROTOCOL_ID,
        stages: ["IQ", "OQ", "PQ"],
        markdown: VALIDATION_PROTOCOL_TEMPLATE,
      },
      200,
    );
  });
  app.get("/compliance/ghs/pictograms", (c) => {
    requirePermission(c, "audit:read");
    return c.json({ pictograms: GHS_PICTOGRAMS }, 200);
  });
  app.post("/compliance/ghs/validate", async (c) => {
    requirePermission(c, "audit:read");
    let parsed: unknown;
    try {
      parsed = await c.req.json();
    } catch {
      return c.json(toolError("invalid JSON body"), 400);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return c.json(toolError("body must be a GHS label data object"), 400);
    }
    return c.json(validateGhsLabel(parsed as GhsLabelData), 200);
  });
  const readJsonObject = async (c: Context<ServerEnv>): Promise<Record<string, unknown> | Response> => {
    let parsed: unknown;
    try {
      parsed = await c.req.json();
    } catch {
      return c.json(toolError("invalid JSON body"), 400);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return c.json(toolError("body must be an object"), 400);
    return parsed as Record<string, unknown>;
  };
  app.post("/aggregation/link", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const result = linkChildren(db, {
      parentCode: body.parentCode as string,
      childCodes: body.childCodes as string[],
      ...(body.parentLevel !== undefined ? { parentLevel: body.parentLevel as string | null } : {}),
      ...(body.childLevel !== undefined ? { childLevel: body.childLevel as string | null } : {}),
      ...(body.gtin !== undefined ? { gtin: body.gtin as string | null } : {}),
      ...(body.lot !== undefined ? { lot: body.lot as string | null } : {}),
      ...(body.expiry !== undefined ? { expiry: body.expiry as string | null } : {}),
      actor: tokenActor(c),
    });
    audit(
      c.get("role"),
      "aggregation.link",
      "packaging",
      result.parentCode,
      JSON.stringify({ linked: result.linked, updated: result.updated, children: result.children.map((x) => x.childCode) }),
      tokenActor(c),
    );
    return c.json(result, 200);
  });
  app.post("/aggregation/unlink", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const childCode = body.childCode as string;
    const unlinked = unlinkChild(db, childCode);
    audit(c.get("role"), "aggregation.unlink", "packaging", childCode, null, tokenActor(c));
    return c.json({ unlinked, childCode }, 200);
  });
  app.post("/aggregation/clear", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const parentCode = body.parentCode as string;
    const removed = clearChildren(db, parentCode);
    audit(c.get("role"), "aggregation.clear", "packaging", parentCode, JSON.stringify({ removed }), tokenActor(c));
    return c.json({ removed, parentCode }, 200);
  });
  app.get("/aggregation/roots", (c) => {
    requirePermission(c, "print:read");
    return c.json({ roots: listAggregationRoots(db) }, 200);
  });
  app.get("/aggregation/links", (c) => {
    requirePermission(c, "print:read");
    const query = c.req.query();
    const limit = query.limit && /^\d+$/.test(query.limit) ? Number.parseInt(query.limit, 10) : undefined;
    return c.json(
      {
        links: listAggregationLinks(db, {
          ...(query.root ? { root: query.root } : {}),
          ...(query.parentCode ? { parentCode: query.parentCode } : {}),
          ...(query.childCode ? { childCode: query.childCode } : {}),
          ...(limit !== undefined ? { limit } : {}),
        }),
      },
      200,
    );
  });
  app.get("/aggregation/tree", (c) => {
    requirePermission(c, "print:read");
    const root = c.req.query("root");
    if (!root) return c.json(toolError("root query parameter is required"), 400);
    return c.json({ tree: getAggregationTree(db, root) }, 200);
  });
  app.get("/aggregation/summary", (c) => {
    requirePermission(c, "print:read");
    const root = c.req.query("root");
    if (!root) return c.json(toolError("root query parameter is required"), 400);
    return c.json(aggregationSummary(db, root), 200);
  });
  app.get("/aggregation/export", (c) => {
    requirePermission(c, "print:read");
    const query = c.req.query();
    if (query.format && query.format !== "csv") return c.json(toolError("format must be csv"), 400);
    const report = exportAggregationCsv(db, {
      ...(query.root ? { root: query.root } : {}),
      ...(query.parentCode ? { parentCode: query.parentCode } : {}),
      ...(query.childCode ? { childCode: query.childCode } : {}),
    });
    c.header("Content-Disposition", 'attachment; filename="lwlabel-aggregation.csv"');
    return c.body(report.content, 200, { "Content-Type": "text/csv; charset=utf-8", "X-Row-Count": String(report.rows) });
  });
  app.post("/aggregation/import", async (c) => {
    requirePermission(c, "print:run");
    let json: unknown;
    try {
      json = await c.req.json();
    } catch {
      return c.json(toolError("invalid JSON body"), 400);
    }
    if (typeof json !== "object" || json === null || Array.isArray(json)) return c.json(toolError("body must be an object"), 400);
    const body = json as { rows?: AggregationImportRow[]; csv?: string };
    const rows = Array.isArray(body.rows) ? body.rows : typeof body.csv === "string" ? parseAggregationCsv(body.csv) : null;
    if (!rows) return c.json(toolError("provide rows or csv"), 400);
    const result = importAggregationRows(db, rows, tokenActor(c));
    audit(c.get("role"), "aggregation.import", "packaging", "batch", JSON.stringify({ linked: result.linked, updated: result.updated, errors: result.errors.length }), tokenActor(c));
    return c.json(result, 200);
  });
  app.openapi(routes.queryPrinter, (c) => {
    requirePermission(c, "print:run");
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

  // ── P4-2 Cluster, HA, backup, observability, optional tenants ──────────────
  const clusterTenant = (c: Context<ServerEnv>): string => {
    const raw = c.req.header("x-lwlabel-tenant") ?? c.req.query("tenant");
    if (requireTenant && !(raw && raw.trim())) throw new HTTPException(400, { message: "X-LWLabel-Tenant header is required" });
    try {
      return validTenant(raw);
    } catch (error) {
      throw new HTTPException(400, { message: error instanceof Error ? error.message : "invalid tenant" });
    }
  };
  const badBody = (c: Context<ServerEnv>, error: unknown) =>
    c.json(toolError(error instanceof Error ? error.message : String(error)), 400);
  const intParam = (raw: string | undefined, fallback: number, min: number, max: number): number => {
    if (!raw || !/^-?\d+$/.test(raw)) return fallback;
    return Math.max(min, Math.min(max, Number.parseInt(raw, 10)));
  };
  const boolParam = (raw: unknown): boolean => raw === true || raw === "true" || raw === "1";

  app.post("/cluster/nodes/heartbeat", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.id !== "string" || !body.id.trim()) return c.json(toolError("id is required"), 400);
    try {
      const node = heartbeatNode(db, {
        id: body.id,
        ...(typeof body.name === "string" ? { name: body.name } : {}),
        ...(typeof body.baseUrl === "string" ? { baseUrl: body.baseUrl } : {}),
        ...(typeof body.role === "string" ? { role: body.role as ClusterNodeRole } : {}),
        ...(typeof body.version === "string" ? { version: body.version } : {}),
        ...(body.metadata && typeof body.metadata === "object" ? { metadata: body.metadata as Record<string, unknown> } : {}),
        ...(typeof body.ttlMs === "number" ? { ttlMs: body.ttlMs } : {}),
      });
      return c.json({ node }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.get("/cluster/status", (c) => {
    requirePermission(c, "print:read");
    return c.json(clusterSnapshot(db, clusterTenant(c)), 200);
  });
  app.post("/cluster/reap", (c) => {
    requirePermission(c, "print:run");
    const result = reapExpired(db);
    audit(c.get("role"), "cluster.reap", "cluster", null, JSON.stringify(result), tokenActor(c));
    return c.json(result, 200);
  });
  app.post("/cluster/queue", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.printerId !== "string" || typeof body.payload !== "string") {
      return c.json(toolError("printerId and payload are required"), 400);
    }
    try {
      const job = enqueueClusterJob(db, {
        tenantId: clusterTenant(c),
        printerId: body.printerId,
        payload: body.payload,
        ...(typeof body.channel === "string" ? { channel: body.channel } : {}),
        ...(typeof body.copies === "number" ? { copies: body.copies } : {}),
        ...(typeof body.templateId === "string" ? { templateId: body.templateId } : {}),
        ...(typeof body.templateVersion === "number" ? { templateVersion: body.templateVersion } : {}),
        ...(typeof body.operator === "string" ? { operator: body.operator } : {}),
        ...(typeof body.maxAttempts === "number" ? { maxAttempts: body.maxAttempts } : {}),
      });
      audit(c.get("role"), "cluster.queue.enqueue", "cluster_job", job.id, job.printerId, tokenActor(c));
      return c.json({ job }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.get("/cluster/queue", (c) => {
    requirePermission(c, "print:read");
    const q = c.req.query();
    const status = q.status && ["pending", "claimed", "sent", "failed", "dead"].includes(q.status) ? (q.status as ClusterJobStatus) : undefined;
    return c.json(
      {
        jobs: listClusterJobs(db, {
          tenantId: clusterTenant(c),
          ...(status ? { status } : {}),
          limit: intParam(q.limit, 100, 1, 500),
        }),
      },
      200,
    );
  });
  app.post("/cluster/queue/claim", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.nodeId !== "string" || !body.nodeId.trim()) return c.json(toolError("nodeId is required"), 400);
    const job = claimNextClusterJob(db, body.nodeId.trim(), {
      tenantId: clusterTenant(c),
      ...(typeof body.leaseMs === "number" ? { leaseMs: body.leaseMs } : {}),
    });
    return c.json({ job }, 200);
  });
  app.post("/cluster/queue/:id/complete", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.nodeId !== "string" || !body.nodeId.trim()) return c.json(toolError("nodeId is required"), 400);
    try {
      const job = completeClusterJob(db, c.req.param("id"), body.nodeId.trim(), {
        ok: boolParam(body.ok),
        ...(typeof body.error === "string" ? { error: body.error } : {}),
        ...(body.result !== undefined ? { result: body.result } : {}),
        ...(typeof body.retryBaseMs === "number" ? { retryBaseMs: body.retryBaseMs } : {}),
      });
      if (!job) return c.json(toolError("job not found"), 404);
      audit(c.get("role"), `cluster.queue.${job.status}`, "cluster_job", job.id, job.lastError, tokenActor(c));
      return c.json({ job }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.post("/cluster/failover", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.nodeId !== "string" || !body.nodeId.trim()) return c.json(toolError("nodeId is required"), 400);
    const result = failoverNode(db, body.nodeId.trim());
    audit(c.get("role"), "cluster.failover", "cluster_node", body.nodeId.trim(), JSON.stringify(result), tokenActor(c));
    return c.json(result, 200);
  });
  app.post("/cluster/leases/acquire", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.name !== "string" || typeof body.owner !== "string") return c.json(toolError("name and owner are required"), 400);
    const result = acquireLease(db, body.name.trim(), body.owner.trim(), typeof body.ttlMs === "number" ? body.ttlMs : 30_000);
    return c.json(result, 200);
  });
  app.get("/cluster/sync/pull", (c) => {
    requirePermission(c, "print:read");
    const siteId = c.req.query("siteId");
    if (!siteId) return c.json(toolError("siteId query parameter is required"), 400);
    try {
      const since = c.req.query("since") || undefined;
      return c.json(pullSiteSync(db, { tenantId: clusterTenant(c), siteId, ...(since ? { since } : {}) }), 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.post("/cluster/sync/push", async (c) => {
    requirePermission(c, "governance:manage");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.siteId !== "string" || !Array.isArray(body.items)) return c.json(toolError("siteId and items[] are required"), 400);
    try {
      const result = pushSiteSync(db, {
        tenantId: clusterTenant(c),
        siteId: body.siteId,
        items: body.items as SiteSyncItem[],
        force: boolParam(body.force),
      });
      audit(c.get("role"), "cluster.sync.push", "site", body.siteId, JSON.stringify({ applied: result.applied.length, skipped: result.skipped.length, conflicts: result.conflicts.length }), tokenActor(c));
      return c.json(result, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.get("/cluster/sync/status", (c) => {
    requirePermission(c, "print:read");
    return c.json({ sites: listSyncSites(db, clusterTenant(c)) }, 200);
  });
  app.get("/cluster/sync/offline-cache", (c) => {
    requirePermission(c, "print:read");
    const siteId = c.req.query("siteId");
    if (!siteId) return c.json(toolError("siteId query parameter is required"), 400);
    return c.json(getOfflineCache(db, { tenantId: clusterTenant(c), siteId }), 200);
  });
  app.get("/cluster/tenants", (c) => {
    requirePermission(c, "governance:manage");
    return c.json({ tenants: listTenants(db) }, 200);
  });
  app.post("/cluster/tenants", async (c) => {
    requirePermission(c, "governance:manage");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.tenantId !== "string") return c.json(toolError("tenantId is required"), 400);
    try {
      const tenant = validTenant(body.tenantId);
      ensureTenant(db, tenant, typeof body.name === "string" ? body.name : undefined);
      audit(c.get("role"), "cluster.tenant.create", "tenant", tenant, null, tokenActor(c));
      return c.json({ tenant }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });

  // Backup & restore (JSON bundle, checksummed, pre-restore safety copy).
  app.post("/backup", (c) => {
    requirePermission(c, "governance:manage");
    try {
      const bundle = createBackupBundle(db);
      const file = writeBackupFile(bundle, backupDir);
      audit(c.get("role"), "backup.create", "backup", file.filename, JSON.stringify({ size: file.size, checksum: file.checksum }), tokenActor(c));
      return c.json({ file }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.get("/backup/export", (c) => {
    requirePermission(c, "governance:manage");
    const bundle = createBackupBundle(db);
    audit(c.get("role"), "backup.export", "backup", bundle.checksum.slice(0, 12), null, tokenActor(c));
    c.header("Content-Disposition", `attachment; filename="lwlabel-backup-${bundle.createdAt.replaceAll(":", "-")}.json"`);
    return c.json(bundle, 200);
  });
  app.get("/backup/files", (c) => {
    requirePermission(c, "governance:manage");
    return c.json({ files: listBackupFiles(backupDir) }, 200);
  });
  app.get("/backup/files/:filename", (c) => {
    requirePermission(c, "governance:manage");
    const filename = c.req.param("filename");
    if (!/^lwlabel-backup-[A-Za-z0-9._-]+\.json$/.test(filename)) return c.json(toolError("invalid backup filename"), 400);
    try {
      const bundle = readBackupFile(`${backupDir.replace(/[\\/]$/, "")}/${filename}`);
      return c.json(bundle, 200);
    } catch (error) {
      return c.json(toolError(error instanceof Error ? error.message : "backup not found"), 404);
    }
  });
  app.post("/backup/restore", async (c) => {
    requirePermission(c, "governance:manage");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(toolError("invalid JSON body"), 400);
    }
    // Accept either the bundle directly or { bundle, filename }.
    const wrapper = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
    if (wrapper && typeof wrapper.filename === "string" && wrapper.bundle === undefined) {
      if (!/^lwlabel-backup-[A-Za-z0-9._-]+\.json$/.test(wrapper.filename)) return c.json(toolError("invalid backup filename"), 400);
      try {
        raw = readBackupFile(`${backupDir.replace(/[\\/]$/, "")}/${wrapper.filename}`);
      } catch (error) {
        return c.json(toolError(error instanceof Error ? error.message : "backup not found"), 404);
      }
    } else if (wrapper && wrapper.bundle && typeof wrapper.bundle === "object") {
      raw = wrapper.bundle;
    }
    try {
      const safety = writeBackupFile(createBackupBundle(db), backupDir);
      const result = restoreBackupBundle(db, raw);
      audit(c.get("role"), "backup.restore", "backup", safety.filename, JSON.stringify({ restored: result.restored }), tokenActor(c));
      return c.json({ ...result, safetyBackup: safety.filename }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });

  // Dashboard, metrics and alerting.
  app.get("/cluster/dashboard", (c) => {
    requirePermission(c, "print:read");
    return c.json(jobDashboard(db, clusterTenant(c)), 200);
  });
  app.get("/cluster/metrics", (c) => {
    requirePermission(c, "print:read");
    return c.json(jsonMetrics(metrics, db, version), 200);
  });
  app.get("/cluster/metrics/prometheus", (c) => {
    requirePermission(c, "print:read");
    return c.body(renderPrometheus(metrics, db, version), 200, { "Content-Type": "text/plain; version=0.0.4; charset=utf-8" });
  });
  app.get("/cluster/alerts/rules", (c) => {
    requirePermission(c, "print:read");
    return c.json({ rules: listAlertRules(db, clusterTenant(c)) }, 200);
  });
  app.post("/cluster/alerts/rules", async (c) => {
    requirePermission(c, "governance:manage");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    try {
      const rule = createAlertRule(db, {
        tenantId: clusterTenant(c),
        name: String(body.name ?? ""),
        metric: String(body.metric ?? ""),
        operator: String(body.operator ?? ""),
        threshold: Number(body.threshold),
        ...(typeof body.windowSec === "number" ? { windowSec: body.windowSec } : {}),
        ...(typeof body.severity === "string" ? { severity: body.severity } : {}),
        ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
        ...(typeof body.webhookUrl === "string" ? { webhookUrl: body.webhookUrl } : {}),
      });
      audit(c.get("role"), "alert.rule.create", "alert_rule", rule.id, `${rule.metric} ${rule.operator} ${rule.threshold}`, tokenActor(c));
      return c.json({ rule }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.patch("/cluster/alerts/rules/:id", async (c) => {
    requirePermission(c, "governance:manage");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    try {
      const rule = updateAlertRule(db, c.req.param("id"), body as Parameters<typeof updateAlertRule>[2]);
      if (!rule) return c.json(toolError("alert rule not found"), 404);
      audit(c.get("role"), "alert.rule.update", "alert_rule", rule.id, null, tokenActor(c));
      return c.json({ rule }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.delete("/cluster/alerts/rules/:id", (c) => {
    requirePermission(c, "governance:manage");
    const id = c.req.param("id");
    const removed = deleteAlertRule(db, id);
    if (!removed) return c.json(toolError("alert rule not found"), 404);
    audit(c.get("role"), "alert.rule.delete", "alert_rule", id, null, tokenActor(c));
    return c.json({ removed: true }, 200);
  });
  app.get("/cluster/alerts/events", (c) => {
    requirePermission(c, "print:read");
    const q = c.req.query();
    return c.json(
      {
        events: listAlertEvents(db, {
          tenantId: clusterTenant(c),
          openOnly: q.open === "1" || q.open === "true",
          limit: intParam(q.limit, 100, 1, 500),
        }),
      },
      200,
    );
  });
  app.post("/cluster/alerts/ack", async (c) => {
    requirePermission(c, "print:read");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const id = typeof body.id === "number" ? body.id : Number(body.id);
    if (!Number.isInteger(id)) return c.json(toolError("numeric id is required"), 400);
    const event = acknowledgeAlertEvent(db, id, tokenActor(c));
    if (!event) return c.json(toolError("alert event not found"), 404);
    audit(c.get("role"), "alert.ack", "alert_event", String(id), null, tokenActor(c));
    return c.json({ event }, 200);
  });
  app.post("/cluster/alerts/evaluate", async (c) => {
    requirePermission(c, "print:run");
    const result = await evaluateAlertRules(db, { tenantId: clusterTenant(c), reg: metrics });
    return c.json(result, 200);
  });
  app.get("/cluster/logs/export", (c) => {
    requirePermission(c, "audit:read");
    const q = c.req.query();
    const tenant = clusterTenant(c);
    const entries = collectLogs(db, {
      ...(q.since ? { since: q.since } : {}),
      limit: intParam(q.limit, 1000, 1, 5000),
      tenantId: tenant,
    });
    if (q.format === "csv") {
      c.header("Content-Disposition", 'attachment; filename="lwlabel-logs.csv"');
      return c.body(logsToCsv(entries), 200, { "Content-Type": "text/csv; charset=utf-8" });
    }
    return c.json({ entries }, 200);
  });

  // ── P4-3 ERP/MES inbound adapters and device triggers ──────────────────────
  const ERP_VENDORS = new Set(["kingdee", "yonyou", "sap", "oracle", "dynamics", "generic"]);
  app.get("/integrations/erp/adapters", (c) => {
    requirePermission(c, "print:read");
    return c.json({ adapters: ERP_ADAPTERS }, 200);
  });
  app.post("/integrations/erp/parse", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const vendor = String(body.vendor ?? "");
    if (!ERP_VENDORS.has(vendor)) return c.json(toolError("vendor must be kingdee|yonyou|sap|oracle|dynamics|generic"), 400);
    if (typeof body.payload !== "string") return c.json(toolError("payload string is required"), 400);
    try {
      const result = parseErpPayload(vendor as ErpVendor, body.payload, typeof body.contentType === "string" ? body.contentType : undefined);
      return c.json(result, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.post("/integrations/erp/import", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    const vendor = String(body.vendor ?? "");
    if (!ERP_VENDORS.has(vendor)) return c.json(toolError("vendor must be kingdee|yonyou|sap|oracle|dynamics|generic"), 400);
    if (typeof body.payload !== "string") return c.json(toolError("payload string is required"), 400);
    if (typeof body.templateId !== "string" || !body.templateId.trim()) return c.json(toolError("templateId is required"), 400);
    try {
      const parsed = parseErpPayload(vendor as ErpVendor, body.payload, typeof body.contentType === "string" ? body.contentType : undefined);
      const printerId = typeof body.printerId === "string" ? body.printerId.trim() : "";
      const copies = Math.max(1, Math.trunc(typeof body.copies === "number" ? body.copies : 1));
      const maxTasks = Math.max(1, Math.min(500, Math.trunc(typeof body.limit === "number" ? body.limit : 500)));
      const tasks = parsed.tasks.slice(0, maxTasks);
      const jobs = [];
      const previews: { externalId: string; itemIndex: number; version: number | undefined; zpl: string }[] = [];
      const errors: string[] = [];
      for (const task of tasks) {
        const rendered = renderTemplateWithData(db, body.templateId.trim(), task.data);
        if (!rendered.zpl) {
          errors.push(`${task.externalId}#${task.itemIndex + 1}: ${rendered.error ?? "export failed"}`);
          continue;
        }
        if (printerId) {
          jobs.push(
            enqueueClusterJob(db, {
              tenantId: clusterTenant(c),
              printerId,
              payload: rendered.zpl,
              channel: "raw",
              copies,
              templateId: body.templateId.trim(),
              templateVersion: rendered.version ?? null,
              operator: `erp:${vendor}`,
            }),
          );
        } else if (previews.length < 20) {
          previews.push({ externalId: task.externalId, itemIndex: task.itemIndex, version: rendered.version, zpl: rendered.zpl });
        }
      }
      audit(
        c.get("role"),
        "integration.erp.import",
        "template",
        body.templateId.trim(),
        JSON.stringify({ vendor, tasks: tasks.length, queued: jobs.length, errors: errors.length }),
        tokenActor(c),
      );
      return c.json(
        {
          vendor,
          documents: parsed.documents,
          tasks: parsed.tasks.length,
          warnings: parsed.warnings,
          queued: jobs.length,
          jobs,
          previews,
          errors,
          tasksPreview: tasks.slice(0, 10).map((t) => ({ externalId: t.externalId, itemIndex: t.itemIndex, data: t.data })),
        },
        200,
      );
    } catch (error) {
      return badBody(c, error);
    }
  });

  app.get("/integrations/devices/protocols", (c) => {
    requirePermission(c, "print:read");
    return c.json(
      {
        protocols: [
          { id: "mqtt", transport: "内置 MQTT 3.1.1 订阅（LWLABEL_MQTT_URL）或 HTTP 转发", sample: { deviceId: "scale-1", protocol: "mqtt", value: 12.5, stable: true } },
          { id: "opcua", transport: "OPC UA 网关（Kepware/Ignition/Node-RED）HTTP 转发", sample: { deviceId: "plc-line1", protocol: "opcua", fields: { tag: "Line1.Ready", triggered: true } } },
          { id: "plc", transport: "PLC 网关 HTTP 转发或 JSON 行 TCP（LWLABEL_DEVICE_TCP_PORT）", sample: { deviceId: "plc-line1", protocol: "plc", fields: { station: "OP10", result: "OK" } } },
          { id: "serial-scanner", transport: "串口转 TCP/键盘楔 HTTP 转发（SCAN|条码）", sample: { deviceId: "scanner-1", protocol: "serial-scanner", payload: "M-100|L01|120" } },
          { id: "scale", transport: "电子秤串口转 TCP/HTTP（WEIGHT|数值|stable）", sample: { deviceId: "scale-1", protocol: "scale", value: 12.5, stable: true } },
          { id: "http", transport: "HTTP webhook / SDK 直接调用", sample: { deviceId: "mes-1", protocol: "http", fields: { orderNo: "SO-001" } } },
        ],
        accepted: DEVICE_PROTOCOLS,
      },
      200,
    );
  });
  app.get("/integrations/devices/rules", (c) => {
    requirePermission(c, "print:read");
    return c.json({ rules: listDeviceRules(db, clusterTenant(c)) }, 200);
  });
  app.post("/integrations/devices/rules", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    if (typeof body.name !== "string" || typeof body.templateId !== "string" || typeof body.printerId !== "string") {
      return c.json(toolError("name, templateId and printerId are required"), 400);
    }
    try {
      const rule = createDeviceRule(db, {
        tenantId: clusterTenant(c),
        name: body.name,
        templateId: body.templateId,
        printerId: body.printerId,
        ...(typeof body.deviceId === "string" ? { deviceId: body.deviceId } : {}),
        ...(typeof body.protocol === "string" ? { protocol: body.protocol } : {}),
        ...(body.condition && typeof body.condition === "object" ? { condition: body.condition as never } : {}),
        ...(typeof body.copies === "number" ? { copies: body.copies } : {}),
        ...(body.mapping && typeof body.mapping === "object" ? { mapping: body.mapping as Record<string, string> } : {}),
        ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
      });
      audit(c.get("role"), "device.rule.create", "device_rule", rule.id, `${rule.deviceId}/${rule.protocol}`, tokenActor(c));
      return c.json({ rule }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.patch("/integrations/devices/rules/:id", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    try {
      const rule = updateDeviceRule(db, c.req.param("id"), body as Parameters<typeof updateDeviceRule>[2]);
      if (!rule) return c.json(toolError("device rule not found"), 404);
      audit(c.get("role"), "device.rule.update", "device_rule", rule.id, null, tokenActor(c));
      return c.json({ rule }, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.delete("/integrations/devices/rules/:id", (c) => {
    requirePermission(c, "print:run");
    const id = c.req.param("id");
    if (!deleteDeviceRule(db, id)) return c.json(toolError("device rule not found"), 404);
    audit(c.get("role"), "device.rule.delete", "device_rule", id, null, tokenActor(c));
    return c.json({ removed: true }, 200);
  });
  app.post("/integrations/devices/events", async (c) => {
    requirePermission(c, "print:run");
    const body = await readJsonObject(c);
    if (body instanceof Response) return body;
    try {
      const result = ingestDeviceEvent(db, {
        tenantId: clusterTenant(c),
        deviceId: String(body.deviceId ?? ""),
        protocol: String(body.protocol ?? ""),
        ...(body.payload !== undefined ? { payload: body.payload } : {}),
        ...(typeof body.value === "number" ? { value: body.value } : {}),
        ...(body.fields && typeof body.fields === "object" ? { fields: body.fields as Record<string, unknown> } : {}),
        ...(typeof body.stable === "boolean" ? { stable: body.stable } : {}),
      } as DeviceEventInput);
      audit(
        c.get("role"),
        "device.event",
        "device",
        String(body.deviceId ?? ""),
        JSON.stringify({ decision: result.decision, jobs: result.jobs.length }),
        tokenActor(c),
      );
      return c.json(result, 200);
    } catch (error) {
      return badBody(c, error);
    }
  });
  app.get("/integrations/devices/events", (c) => {
    requirePermission(c, "print:read");
    const q = c.req.query();
    return c.json(
      { events: listDeviceEvents(db, { tenantId: clusterTenant(c), limit: intParam(q.limit, 100, 1, 500) }) },
      200,
    );
  });
  return app;
}
