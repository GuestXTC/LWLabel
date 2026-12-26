import { z } from "zod";
import type { MeasuredFootprint, ObjectBoundsCtx } from "@lwlabel/core/lib/objectBounds";
import { validateEanUpc, type EanUpcType } from "@lwlabel/core/lib/eanUpcValidate";
import { computePreflight } from "@lwlabel/core/lib/preflight";
import { validateFieldValue, worstRuleSeverity } from "@lwlabel/core/lib/fieldRules";
import { makeVariableValueOf } from "@lwlabel/core/lib/variableFormula";
import type { LeafObject } from "@lwlabel/core/registry/leafObject";
import type { LabelObject } from "@lwlabel/core/types/Group";
import { designAsPageLabel, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { textSourcesOf } from "@lwlabel/core/lib/textSource";
import type { Variable } from "@lwlabel/core/types/Variable";
import { PREFLIGHT_SEVERITY, type PreflightFinding, type PreflightKind } from "@lwlabel/core/types/preflight";

/** The six rules the v0.11 plan names, plus `other` for findings the editor's
 *  own producers raise beyond that table (they still print, so they are never
 *  dropped — just not one of the six). */
export const PREFLIGHT_RULES = [
  "emptyField",
  "oversize",
  "offLabel",
  "barcodeUnscannable",
  "dpiMismatch",
  "missingCapability",
  "other",
] as const;
export type PreflightRule = (typeof PREFLIGHT_RULES)[number];

export type PreflightLevel = "error" | "warn";

export interface PreflightIssue {
  rule: PreflightRule;
  /** The editor producer kind, or `requiredFieldEmpty` for the data-side rule. */
  code: string;
  level: PreflightLevel;
  message: string;
  objectId?: string;
  pageIndex?: number;
  detail?: string;
}

export interface PreflightReport {
  ok: boolean;
  errors: PreflightIssue[];
  warnings: PreflightIssue[];
}

/** Loose shape of what a design file carries for these checks; the headless
 *  schema validates the full file elsewhere, so only the sliced fields are
 *  typed here (an imported file may lack any of them). */
export interface PreflightDesignFile {
  label?: { dpmm?: number; widthMm?: number; heightMm?: number; hostCommands?: readonly string[] };
  pages?: readonly { objects?: readonly unknown[]; hostCommands?: readonly string[] }[];
  variables?: readonly {
    id?: string;
    name?: string;
    defaultValue?: string;
    kind?: "value" | "expr";
    formula?: string;
    transforms?: Variable["transforms"];
    validationRules?: Variable["validationRules"];
  }[];
}

export interface PreflightPrinter {
  id?: string;
  dpi?: number;
  /** Capability tokens the target device declares, e.g. `cutter`. */
  features?: readonly string[];
}

export interface PreflightRequest {
  designFile: PreflightDesignFile;
  /** Values for the design's variables, keyed by variable name. Absent means
   *  the caller has no dataset loaded, so the required-field rule is skipped. */
  data?: Readonly<Record<string, string>>;
  printer?: PreflightPrinter;
  /** Canvas-measured footprints (e.g. resized barcodes), keyed by object id. */
  measured?: Readonly<Record<string, MeasuredFootprint>>;
}

const measuredFootprintSchema = z.object({
  width: z.number(),
  height: z.number(),
  barHeightDots: z.number().optional(),
  barLeftDots: z.number().optional(),
  barTopDots: z.number().optional(),
  uprightBarWDots: z.number().optional(),
  uprightBarHDots: z.number().optional(),
  sample: z.boolean().optional(),
});

/** Wire shape of the route; the design file stays open because the engine, not
 *  the schema, decides what a checkable design is. */
export const preflightBodyShape = {
  designFile: z.unknown().describe("The design file to check"),
  data: z.record(z.string(), z.string()).optional().describe("Variable values of the row about to print"),
  printer: z
    .object({ id: z.string().optional(), dpi: z.number().optional(), features: z.array(z.string()).optional() })
    .optional()
    .describe("The target device's dpi and capability tokens"),
  measured: z
    .record(z.string(), measuredFootprintSchema)
    .optional()
    .describe("Canvas-measured footprints keyed by object id"),
};

export const preflightIssueSchema = z.object({
  rule: z.enum(PREFLIGHT_RULES),
  code: z.string(),
  level: z.enum(["error", "warn"]),
  message: z.string(),
  objectId: z.string().optional(),
  pageIndex: z.number().optional(),
  detail: z.string().optional(),
});

export const preflightReportSchema = z.object({
  ok: z.boolean(),
  errors: z.array(preflightIssueSchema),
  warnings: z.array(preflightIssueSchema),
});

/** Rule of each editor finding kind, when it maps onto one of the six. */
const RULE_OF: Partial<Record<PreflightKind, PreflightRule>> = {
  offLabelOutside: "offLabel",
  offLabelClipped: "offLabel",
  textOverset: "oversize",
  blockTooNarrow: "oversize",
  barcodeTooSmall: "barcodeUnscannable",
  barcodeQuietZone: "barcodeUnscannable",
  checkDigitMismatch: "barcodeUnscannable",
  emptyContent: "emptyField",
};

/** A pre-print gate is stricter than the editor: what the canvas only warns
 *  about (it still prints) blocks the press at output time. Kept here, not in
 *  core, so the canvas UX does not change. */
const STRICT_LEVEL: Partial<Record<PreflightKind, PreflightLevel>> = {
  offLabelOutside: "error",
  offLabelClipped: "error",
  textOverset: "error",
  blockTooNarrow: "error",
  barcodeTooSmall: "error",
  barcodeQuietZone: "error",
  checkDigitMismatch: "error",
  emptyContent: "error",
};

const MESSAGES: Partial<Record<PreflightKind, string>> = {
  offLabelOutside: "对象超出标签可打印区域",
  offLabelClipped: "对象被标签边缘裁切",
  textOverset: "文本宽度超过对象宽度",
  blockTooNarrow: "文本块过窄，内容无法排下",
  barcodeTooSmall: "条码模块宽度过小，可能无法扫描",
  barcodeQuietZone: "条码静区不足，可能无法扫描",
  checkDigitMismatch: "条码校验位与内容不符，打印机会重算",
  emptyContent: "字段内容为空",
  unknownType: "对象类型不受支持，不会打印",
  renderFailed: "对象渲染失败",
  imageMissing: "图片数据缺失",
};

function levelOf(kind: PreflightKind): PreflightLevel {
  return STRICT_LEVEL[kind] ?? (PREFLIGHT_SEVERITY[kind] === "error" ? "error" : "warn");
}

function ruleOf(kind: PreflightKind): PreflightRule {
  return RULE_OF[kind] ?? "other";
}

/** Every object that prints, in page order, so a finding can be traced back to
 *  its page for a jump-to-object. Groups are expanded — the container has no
 *  emitter, so judging it as a leaf would report an unsupported type — and
 *  `includeInExport: false` subtrees are skipped, exactly as export does. */
function leavesOf(file: PreflightDesignFile): { leaf: LeafObject; pageIndex: number }[] {
  const out: { leaf: LeafObject; pageIndex: number }[] = [];
  const collect = (objects: readonly unknown[], pageIndex: number): void => {
    for (const node of objects) {
      if (typeof node !== "object" || node === null || !("id" in node) || !("type" in node)) continue;
      const object = node as LabelObject;
      if (object.includeInExport === false) continue;
      if (object.type === "group") {
        // A hand-written or foreign file can carry a group without a children
        // array; expanding nothing beats crashing the whole gate.
        if (!Array.isArray(object.children)) continue;
        collect(object.children, pageIndex);
        continue;
      }
      out.push({ leaf: object, pageIndex });
    }
  };
  for (const [pageIndex, page] of (file.pages ?? []).entries()) {
    // `page.objects` comes from the same untrusted JSON as group children:
    // `objects: {}` must not crash the gate either.
    if (!Array.isArray(page.objects)) continue;
    collect(page.objects, pageIndex);
  }
  return out;
}

/** `«name»` is the design file's variable token. */
function referencesVariable(leaf: LeafObject, name: string): boolean {
  try {
    return JSON.stringify(leaf.props).includes(`«${name}»`);
  } catch {
    return false;
  }
}

/** Required-field rule: a declared variable with no value in the supplied row.
 *  The editor's `emptyContent` only sees the design; this one sees the data
 *  about to print, which is what a pre-press gate must catch. */
function requiredFieldIssues(
  file: PreflightDesignFile,
  data: Readonly<Record<string, string>>,
  leaves: readonly { leaf: LeafObject; pageIndex: number }[],
): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  for (const variable of file.variables ?? []) {
    const name = variable.name;
    if (!name) continue;
    const value = data[name];
    if (typeof value === "string" && value.trim().length > 0) continue;
    const carrier = leaves.find(({ leaf }) => referencesVariable(leaf, name));
    // A declared variable no printable object uses would print nowhere; do not
    // block a row for data that never reaches the printer.
    if (!carrier) continue;
    out.push({
      rule: "emptyField",
      code: "requiredFieldEmpty",
      level: "error",
      message: `必填变量「${name}」为空`,
      objectId: carrier.leaf.id,
      pageIndex: carrier.pageIndex,
      detail: name,
    });
  }
  return out;
}

/** Declarative variable validation rules judged against the row about to
 *  print. Formula and transform results are resolved the same way export does,
 *  so a rule never sees an intermediate value. */
function fieldRuleIssues(
  file: PreflightDesignFile,
  data: Readonly<Record<string, string>>,
  leaves: readonly { leaf: LeafObject; pageIndex: number }[],
): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  const variables = (file.variables ?? []) as unknown as Variable[];
  if (!variables.some((v) => v.validationRules && v.validationRules.length > 0)) return out;
  const now = new Date();
  const valueOf = makeVariableValueOf(
    variables,
    (variable) => data[variable.name] ?? variable.defaultValue ?? "",
    "preview",
    now,
  );
  for (const variable of variables) {
    const name = variable.name;
    const rules = variable.validationRules;
    if (!name || !rules || rules.length === 0) continue;
    const carrier = leaves.find(({ leaf }) => referencesVariable(leaf, name));
    if (!carrier) continue;
    const value = valueOf(name) ?? "";
    const violations = validateFieldValue(value, rules);
    const severity = worstRuleSeverity(violations);
    if (severity === null) continue;
    out.push({
      rule: "other",
      code: "fieldRuleViolation",
      level: severity === "error" ? "error" : "warn",
      message: `变量「${name}」校验规则未通过`,
      objectId: carrier.leaf.id,
      pageIndex: carrier.pageIndex,
      detail: violations.map((v) => `${name} = “${value}” ${v.message}`).join("；"),
    });
  }
  return out;
}

/** Template DPI vs device DPI. A whole multiple still resamples cleanly (a
 *  203-dpi design on a 406-dpi head prints identical dots), so only a
 *  non-integer ratio warrants the warning. */
function dpiIssue(file: PreflightDesignFile, printer: PreflightPrinter | undefined): PreflightIssue | null {
  const dpmm = file.label?.dpmm;
  const dpi = printer?.dpi;
  if (!dpmm || !dpi) return null;
  const templateDpi = Math.round(dpmm * 25.4);
  if (templateDpi === Math.round(dpi)) return null;
  const ratio = dpi / templateDpi;
  const multiple = Math.abs(ratio - Math.round(ratio)) < 0.02 || Math.abs(1 / ratio - Math.round(1 / ratio)) < 0.02;
  if (multiple) return null;
  return {
    rule: "dpiMismatch",
    code: "resolutionMismatch",
    level: "warn",
    message: `模板 ${templateDpi} dpi 与打印机 ${Math.round(dpi)} dpi 不匹配`,
    detail: `${templateDpi} → ${Math.round(dpi)}`,
  };
}

/** Cutter use is declared by ^CN in the setup/host command stream; a device
 *  without the token would stall waiting for a cut it never takes. */
function cutterIssue(file: PreflightDesignFile, printer: PreflightPrinter | undefined): PreflightIssue | null {
  const commands = [...(file.label?.hostCommands ?? []), ...(file.pages ?? []).flatMap((p) => p.hostCommands ?? [])];
  const usesCutter = commands.some((line) => /\^CN/.test(line));
  if (!usesCutter) return null;
  if ((printer?.features ?? []).includes("cutter")) return null;
  return {
    rule: "missingCapability",
    code: "missingPrinterCapability",
    level: "warn",
    message: "模板使用了切刀（^CN），目标打印机未声明切刀能力",
    detail: "cutter",
  };
}

const EAN_UPC_TYPES = new Set<string>(["ean13", "ean8", "upca", "upce"]);

/** A typed check digit the printer will recompute and print as a different
 *  number than the operator entered. The editor raises this from its value
 *  producers (which need a live data row); the gate re-checks it offline. */
function checkDigitIssues(
  leaves: readonly { leaf: LeafObject; pageIndex: number }[],
  seen: ReadonlySet<string>,
): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  for (const { leaf, pageIndex } of leaves) {
    if (!EAN_UPC_TYPES.has(leaf.type)) continue;
    if (seen.has(`${leaf.id}:checkDigitMismatch`)) continue;
    const content = (leaf.props as { content?: unknown }).content;
    if (typeof content !== "string" || content.length === 0) continue;
    const verdict = validateEanUpc(leaf.type as EanUpcType, content);
    if (verdict.status !== "badCheck") continue;
    out.push({
      rule: "barcodeUnscannable",
      code: "checkDigitMismatch",
      level: "error",
      message: MESSAGES.checkDigitMismatch ?? "条码校验位与内容不符",
      objectId: leaf.id,
      pageIndex,
      detail: `${verdict.got ?? ""} ≠ ${verdict.expected ?? ""}`,
    });
  }
  return out;
}

function toIssue(finding: PreflightFinding, pageIndex: number | undefined): PreflightIssue {
  return {
    rule: ruleOf(finding.kind),
    code: finding.kind,
    level: levelOf(finding.kind),
    message: MESSAGES[finding.kind] ?? finding.kind,
    objectId: finding.objectId,
    ...(pageIndex === undefined ? {} : { pageIndex }),
    ...(finding.detail ? { detail: finding.detail } : {}),
  };
}

/** Print-time preflight: the editor's own producers (geometry, overset,
 *  barcode scannability, check digit) re-run against the stored design, plus
 *  the three checks only a target device can answer (required data, dpi,
 *  capability). Errors block the press; warnings are shown and let it pass. */
export function runPreflight(request: PreflightRequest): PreflightReport {
  const file = request.designFile;
  const pages = leavesOf(file);
  const pageOfObject = new Map(pages.map(({ leaf, pageIndex }) => [leaf.id, pageIndex]));

  const variables = (file.variables ?? []) as unknown as Variable[];
  const ctx: ObjectBoundsCtx = {
    // A stored design label is page-scope identical; the brand's documented
    // mint keeps this out of the pinned-cast list.
    label: designAsPageLabel((file.label ?? {}) as LabelConfig),
    variables,
    ...(request.measured ? { measured: new Map(Object.entries(request.measured)) } : {}),
  };
  // Off-label content is clipped by the label at print/preview time, so it
  // is not a gate finding; objects may be parked outside while editing.
  // Resolve each page's named text sources from that page's full objects so
  // source content (not the «name» reference) drives the checks.
  const findings = (file.pages ?? []).flatMap((page, pageIndex) => {
    const pageLeaves = pages.filter((p) => p.pageIndex === pageIndex).map((p) => p.leaf);
    if (pageLeaves.length === 0) return [];
    const objects = Array.isArray(page.objects) ? (page.objects as LabelObject[]) : [];
    const sources = textSourcesOf(objects, variables);
    return computePreflight(pageLeaves, { ...ctx, sources }, "mm");
  }).filter(
    (f) => f.kind !== "offLabelOutside" && f.kind !== "offLabelClipped",
  );

  const issues: PreflightIssue[] = findings.map((finding) => toIssue(finding, pageOfObject.get(finding.objectId)));
  const seen = new Set(findings.map((f) => `${f.objectId}:${f.kind}`));
  issues.push(...checkDigitIssues(pages, seen));
  if (request.data !== undefined) {
    issues.push(...requiredFieldIssues(file, request.data, pages));
    issues.push(...fieldRuleIssues(file, request.data, pages));
  }
  const dpi = dpiIssue(file, request.printer);
  if (dpi) issues.push(dpi);
  const cutter = cutterIssue(file, request.printer);
  if (cutter) issues.push(cutter);

  const order = (a: PreflightIssue, b: PreflightIssue) =>
    a.level === b.level ? 0 : a.level === "error" ? -1 : 1;
  const errors = issues.filter((i) => i.level === "error").sort(order);
  const warnings = issues.filter((i) => i.level === "warn").sort(order);
  return { ok: errors.length === 0, errors, warnings };
}
