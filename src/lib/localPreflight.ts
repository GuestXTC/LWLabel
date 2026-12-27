import { validateEanUpc, type EanUpcType } from "@lwlabel/core/lib/eanUpcValidate";
import { rfidPreflightIssues } from "@lwlabel/core/lib/rfidSimulator";
import { computePreflight, PREFLIGHT_SEVERITY, type PreflightFinding, type PreflightKind } from "@lwlabel/core/lib/preflight";
import { checkScriptSyntax, runRecordHook } from "@lwlabel/core/lib/scriptEngine";
import { applyTransforms, applyTransformsResult, validateTransformSteps } from "@lwlabel/core/lib/transforms";
import { resolveForRow, scriptedRowCells } from "@lwlabel/core/lib/variableBinding";
import { validateFieldValue, worstRuleSeverity } from "@lwlabel/core/lib/fieldRules";
import { exportableLeaves, pageLabelConfig, type Page } from "@lwlabel/core/types/Group";
import { effectiveDpmm, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { ColumnMapping, Variable } from "@lwlabel/core/types/Variable";
import type { LeafObject } from "@lwlabel/core/registry/leafObject";
import type { MeasuredFootprint } from "@lwlabel/core/lib/objectBounds";
import { textSourcesOf } from "@lwlabel/core/lib/textSource";
import type { PrintTransport } from "./printTarget";
import type { PreflightIssue, PreflightReport } from "./preflightApi";
import { isIntegerDensityRatio } from "./printDpi";

/** The slice of the live document the desktop check needs. Structural on
 *  purpose so tests can build it without the whole label store. */
export interface LocalPreflightState {
  label: LabelConfig;
  pages: readonly Page[];
  variables: readonly Variable[];
  columnMapping: ColumnMapping | null;
  dataset: {
    headers: readonly string[];
    rows: readonly (readonly string[])[];
    activeRowIndex?: number;
  } | null;
}

export interface LocalPreflightPrinter {
  id?: string;
  /** Head density in dpi, resolved from the device profile. */
  dpi?: number;
  features?: readonly string[];
  transport?: PrintTransport;
}

interface PlacedLeaf {
  leaf: LeafObject;
  pageIndex: number;
}

/** The same leaf set the press prints: groups expanded (their children keep
 *  page coordinates, and a group node itself has no emitter, so it must never
 *  be reported as an unknown type) and `includeInExport === false` subtrees
 *  skipped, exactly as export does. */
function leavesOf(state: LocalPreflightState): PlacedLeaf[] {
  const out: PlacedLeaf[] = [];
  for (const [pageIndex, page] of state.pages.entries()) {
    for (const leaf of exportableLeaves(page.objects)) out.push({ leaf, pageIndex });
  }
  return out;
}

/** Rule of each editor finding kind, when it maps onto one of the six gate
 *  rules. Mirrors packages/headless/src/preflight.ts. */
const RULE_OF: Partial<Record<PreflightKind, PreflightIssue["rule"]>> = {
  offLabelOutside: "offLabel",
  offLabelClipped: "offLabel",
  textOverset: "oversize",
  blockTooNarrow: "oversize",
  barcodeTooSmall: "barcodeUnscannable",
  barcodeQuietZone: "barcodeUnscannable",
  checkDigitMismatch: "barcodeUnscannable",
  emptyContent: "emptyField",
  fieldRuleViolation: "other",
};

/** The gate is stricter than the canvas: what only warns while editing still
 *  blocks a print that would ship a broken label. */
const STRICT_ERRORS = new Set<PreflightKind>([
  "offLabelOutside",
  "offLabelClipped",
  "textOverset",
  "blockTooNarrow",
  "barcodeTooSmall",
  "barcodeQuietZone",
  "checkDigitMismatch",
  "emptyContent",
]);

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
  suspiciousChars: "内容含不可见或易混淆字符",
  markerValueUnsafe: "变量值含打印时会损坏符号的字符",
  markerArmFailed: "变量模板无法在打印机上展开",
  gs1ValueInvalid: "GS1 变量值不符合 AI 规则",
  gs1ContentUnparsed: "GS1 内容无法分段，会按原文发送",
  previewApproximate: "预览与实际符号近似，打印本身不受影响",
  printerSupportLimited: "该码制在部分打印机上可能不输出",
  cjkFontMissing: "中文字体缺失：内置字体不含中文，请改用中文字体或位图输出",
  gs1Compliance: "GS1 / UDI 合规提示：有效期已过期或临近，请核对日期",
  qrRotatedStatic: "旋转二维码会烘焙为静态图，变量不再逐张替换",
  qrRotatedModel2: "旋转的 Model 1 二维码会按 Model 2 输出",
  maxicodeModeMissingScm: "MaxiCode 模式 2/3 缺少结构化承运信息",
  aztecEcLevelOutOfRange: "Aztec 纠错等级超出可编码范围",
  fieldRuleViolation: "变量校验规则未通过",
};

const ruleOf = (kind: PreflightKind): PreflightIssue["rule"] => RULE_OF[kind] ?? "other";
const levelOf = (kind: PreflightKind): PreflightIssue["level"] =>
  STRICT_ERRORS.has(kind) || PREFLIGHT_SEVERITY[kind] === "error" ? "error" : "warn";

function toIssue(finding: PreflightFinding, pageIndex: number | undefined): PreflightIssue {
  const level =
    finding.kind === "fieldRuleViolation"
      ? finding.severity === "error"
        ? "error"
        : "warn"
      : levelOf(finding.kind);
  return {
    rule: ruleOf(finding.kind),
    code: finding.kind,
    level,
    message: MESSAGES[finding.kind] ?? finding.kind,
    objectId: finding.objectId,
    ...(pageIndex === undefined ? {} : { pageIndex }),
    ...(finding.detail ? { detail: finding.detail } : {}),
  };
}

/** The value of each variable for one data row, read the way the press reads
 *  it: only a saved binding selects a column, so an unbound variable prints
 *  its default even when some column happens to share the variable's name. */
export function rowValuesFor(
  state: Pick<LocalPreflightState, "variables" | "columnMapping" | "dataset"> & { label?: LabelConfig },
  row: readonly string[] | undefined,
  rowIndex = -1,
): Record<string, string> {
  const out: Record<string, string> = {};
  const headers = state.dataset?.headers ?? [];
  const scripts = state.label?.scripts;
  const cells = row && scripts && rowIndex >= 0
    ? scriptedRowCells(headers, row, scripts, rowIndex)
    : row;
  for (const variable of state.variables) {
    const header = state.columnMapping?.bindings?.[variable.id];
    const column = header === undefined ? -1 : headers.indexOf(header);
    const raw = cells && column >= 0 ? (cells[column] ?? "") : (variable.defaultValue ?? "");
    out[variable.name] = variable.transforms?.length ? applyTransforms(raw, variable.transforms) : raw;
  }
  return out;
}

/** Rows the press would read: every dataset row, or the defaults with no data. */
export function dataRowsFor(state: LocalPreflightState): Record<string, string>[] {
  const rows = state.dataset?.rows ?? [];
  if (rows.length === 0) return [rowValuesFor(state, undefined)];
  return rows.map((row, index) => rowValuesFor(state, row, index));
}

/** Static and per-row validation of document scripts and transform pipelines.
 *  Any error blocks the print gate: a script or regex that fails at runtime
 *  would otherwise silently print the untransformed/previous value. */
export function scriptAndTransformIssues(state: LocalPreflightState): PreflightIssue[] {
  const out: PreflightIssue[] = [];
  const scripts = state.label.scripts;
  const headers = state.dataset?.headers ?? state.variables.map((v) => v.name);
  const rows = state.dataset?.rows ?? [];
  const plainRows: readonly (readonly string[])[] = rows.length > 0
    ? rows
    : [state.variables.map((v) => v.defaultValue ?? "")];
  if (scripts) {
    for (const hook of ["onRecord", "onProcess", "onPostPrint"] as const) {
      const source = (scripts[hook] ?? "").trim();
      if (!source) continue;
      const syntax = checkScriptSyntax(source);
      if (syntax) {
        out.push({
          rule: "other",
          code: "scriptSyntax",
          level: "error",
          message: `脚本语法错误：${hook}`,
          detail: `第 ${syntax.line} 行：${syntax.message}`,
        });
        continue;
      }
      if (hook === "onPostPrint") continue;
      let failed = 0;
      for (let i = 0; i < plainRows.length && failed < 3; i++) {
        const cells = plainRows[i] ?? [];
        const record: Record<string, string> = {};
        headers.forEach((h, c) => { record[h] = cells[c] ?? ""; });
        const result = runRecordHook(source, hook, record, {}, i);
        if (!result.ok) {
          failed++;
          const at = rows.length > 0 ? `第 ${i + 1} 行 · ` : "";
          out.push({
            rule: "other",
            code: "scriptRuntime",
            level: "error",
            message: `脚本运行错误：${hook}`,
            detail: `${at}第 ${result.error?.line ?? 1} 行：${result.error?.message ?? "执行失败"}`,
          });
        }
      }
    }
  }
  for (const variable of state.variables) {
    const steps = variable.transforms;
    if (!steps || steps.length === 0) continue;
    const invalid = validateTransformSteps(steps);
    if (invalid) {
      out.push({
        rule: "other",
        code: "transformInvalid",
        level: "error",
        message: `变量「${variable.name}」变换无效`,
        detail: invalid,
      });
      continue;
    }
    const header = state.columnMapping?.bindings?.[variable.id];
    const column = header === undefined ? -1 : headers.indexOf(header);
    let failed = 0;
    for (let i = 0; i < plainRows.length && failed < 3; i++) {
      const raw = column >= 0 ? (plainRows[i]?.[column] ?? "") : (variable.defaultValue ?? "");
      const outcome = applyTransformsResult(raw, steps);
      if (!outcome.error) continue;
      failed++;
      const at = rows.length > 0 ? `第 ${i + 1} 行` : "默认值";
      out.push({
        rule: "other",
        code: "transformRuntime",
        level: "error",
        message: `变量「${variable.name}」变换运行失败`,
        detail: `${at}：${outcome.error}`,
      });
    }
    for (let s = 0; s < (variable.compositeSegments?.length ?? 0); s++) {
      const seg = variable.compositeSegments?.[s];
      if (seg?.kind !== 'variable' || !seg.transforms?.length) continue;
      const segSteps = seg.transforms;
      const segInvalid = validateTransformSteps(segSteps);
      if (segInvalid) {
        out.push({
          rule: "other",
          code: "transformInvalid",
          level: "error",
          message: `变量「${variable.name}」组合段 ${s + 1} 变换无效`,
          detail: segInvalid,
        });
      }
    }
  }
  return out;
}

const MARKER_RE = /«([^»]+)»/g;

function variableCarriers(leaves: readonly PlacedLeaf[], variables: readonly Variable[]): Map<string, PlacedLeaf> {
  const byName = new Map(variables.map((v) => [v.name, v]));
  const carriers = new Map<string, PlacedLeaf>();
  for (const placed of leaves) {
    const props = JSON.stringify(placed.leaf.props ?? {});
    for (const match of props.matchAll(MARKER_RE)) {
      const name = match[1];
      if (name && byName.has(name) && !carriers.has(name)) carriers.set(name, placed);
    }
  }
  return carriers;
}

/** A declared variable injected into any object but empty in a row the press
 *  would read. The canvas `emptyContent` only sees the design; this sees the
 *  actual data about to go to the printer. */
function requiredFieldIssues(state: LocalPreflightState, leaves: readonly PlacedLeaf[]): PreflightIssue[] {
  const carriers = variableCarriers(leaves, state.variables);
  const rows = dataRowsFor(state);
  const out: PreflightIssue[] = [];
  for (const variable of state.variables) {
    const carrier = carriers.get(variable.name);
    if (!carrier) continue;
    const emptyAt: number[] = [];
    for (const [i, row] of rows.entries()) {
      if ((row[variable.name] ?? "").trim() === "") emptyAt.push(i);
    }
    if (emptyAt.length === 0) continue;
    const detail = emptyAt.length === rows.length
      ? "打印的所有行"
      : `第 ${emptyAt.slice(0, 4).map((i) => i + 1).join("、")}${emptyAt.length > 4 ? "…" : ""} 行`;
    out.push({
      rule: "emptyField",
      code: "requiredFieldEmpty",
      level: "error",
      message: `必填变量「${variable.name}」为空`,
      objectId: carrier.leaf.id,
      pageIndex: carrier.pageIndex,
      detail,
    });
  }
  return out;
}

/** Declarative variable rules checked against every row the job would print
 *  (or the default when there is no dataset). Mirrors the canvas finding, but
 *  runs here so an error-level rule blocks the press even when the user never
 *  looked at the canvas. */
function fieldRuleIssues(state: LocalPreflightState, leaves: readonly PlacedLeaf[]): PreflightIssue[] {
  const carriers = variableCarriers(leaves, state.variables);
  const rowIndexes =
    state.dataset && state.dataset.rows.length > 0
      ? state.dataset.rows.map((_, i) => i)
      : [-1];
  const now = new Date();
  const out: PreflightIssue[] = [];
  for (const variable of state.variables) {
    const rules = variable.validationRules;
    if (!rules || rules.length === 0) continue;
    const carrier = carriers.get(variable.name);
    if (!carrier) continue;
    let severity: "error" | "warning" | null = null;
    const details: string[] = [];
    for (const rowIdx of rowIndexes) {
      const value = resolveForRow(
        `«${variable.name}»`,
        rowIdx,
        state.variables,
        state.dataset,
        state.columnMapping,
        now,
        undefined,
        state.label.scripts,
      );
      const violations = validateFieldValue(value, rules);
      if (violations.length === 0) continue;
      const worst = worstRuleSeverity(violations);
      if (worst === "error") severity = "error";
      else if (severity === null) severity = "warning";
      const at = rowIdx < 0 ? "默认值" : `第 ${rowIdx + 1} 行`;
      for (const violation of violations) {
        if (details.length >= 4) break;
        details.push(`${at}：${variable.name} = “${value}” ${violation.message}`);
      }
    }
    if (severity === null) continue;
    out.push({
      rule: "other",
      code: "fieldRuleViolation",
      level: severity === "error" ? "error" : "warn",
      message: `变量「${variable.name}」校验规则未通过`,
      objectId: carrier.leaf.id,
      pageIndex: carrier.pageIndex,
      detail: details.join("；") + (details.length >= 4 ? "；…" : ""),
    });
  }
  return out;
}

const EAN_UPC_TYPES = new Set<string>(["ean13", "ean8", "upca", "upce"]);

function checkDigitIssues(leaves: readonly PlacedLeaf[], seen: ReadonlySet<string>): PreflightIssue[] {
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

/** Only a non-integer density ratio warrants a warning: 203→406 is the same
 *  dot grid, while 203→300 resamples every glyph. */
function dpiIssue(state: LocalPreflightState, printer: LocalPreflightPrinter | undefined): PreflightIssue | null {
  const templateDpi = Math.round(effectiveDpmm(state.label) * 25.4);
  const dpi = printer?.dpi;
  if (!dpi || templateDpi === Math.round(dpi)) return null;
  const multiple = isIntegerDensityRatio(templateDpi, Math.round(dpi));
  if (multiple) return null;
  return {
    rule: "dpiMismatch",
    code: "resolutionMismatch",
    level: "warn",
    message: `模板 ${templateDpi} dpi 与打印机 ${Math.round(dpi)} dpi 不匹配`,
    detail: `${templateDpi} → ${Math.round(dpi)}`,
  };
}

/** Capability warnings derived from the printer profile table: cutter,
 *  peel-off and RFID settings only make sense when the device declares the
 *  matching feature. Missing profile data warns rather than silently passing,
 *  so a mislabelled queue is caught before the label is sent. */
function capabilityIssues(state: LocalPreflightState, printer: LocalPreflightPrinter | undefined): PreflightIssue[] {
  const features = new Set(printer?.features ?? []);
  const labelCommands = (state.label as { hostCommands?: readonly string[] }).hostCommands ?? [];
  const commands = [...labelCommands, ...state.pages.flatMap((page) => page.hostCommands ?? [])];
  const out: PreflightIssue[] = [];
  const cutterUsed = commands.some((line) => /\^CN/.test(line)) || state.label.mediaMode === "D";
  if (cutterUsed && !features.has("cutter")) {
    out.push({
      rule: "missingCapability",
      code: "missingPrinterCapability",
      level: "warn",
      message: "模板使用了切刀（^CN / ^MM D），目标打印机未声明切刀能力",
      detail: "cutter",
    });
  }
  const peelerUsed = state.label.mediaMode === "V" || state.label.mediaModePrepeel === "Y";
  if (peelerUsed && !features.has("peeler")) {
    out.push({
      rule: "missingCapability",
      code: "missingPrinterCapability",
      level: "warn",
      message: "模板使用了剥离模式/预剥离（^MM V/Y），目标打印机未声明剥离器能力",
      detail: "peeler",
    });
  }
  const rfidUsed =
    state.label.rfidWrite !== undefined ||
    state.label.rfidTagData !== undefined ||
    state.label.rfidLock !== undefined ||
    state.label.rfidAccessPassword !== undefined ||
    state.label.rfidKillPassword !== undefined ||
    state.label.rfidKillAfterWrite === true;
  if (rfidUsed && !features.has("rfid")) {
    out.push({
      rule: "missingCapability",
      code: "missingPrinterCapability",
      level: "warn",
      message: "模板启用了 RFID / Gen2 编码，目标打印机未声明 RFID 编码能力",
      detail: "rfid",
    });
  }
  if (rfidUsed) {
    // Hardware-dependent / semantic RFID checks stay visible whether or not
    // the printer profile declares an RFID encoder.
    for (const issue of rfidPreflightIssues(state.label)) {
      out.push({ rule: "other", ...issue });
    }
  }
  return out;
}

/** Desktop/web fallback for the server's `/preflight`: same rules, no HTTP.
 *  `measured` carries the canvas's rendered footprints so a resized barcode is
 *  judged by its real size instead of the registry default box. */
export function runLocalPreflight(
  state: LocalPreflightState,
  printer?: LocalPreflightPrinter,
  measured?: ReadonlyMap<string, MeasuredFootprint>,
): PreflightReport {
  const placed = leavesOf(state);
  const issues: PreflightIssue[] = [];

  for (const [pageIndex, page] of state.pages.entries()) {
    const pageLeaves = placed.filter((p) => p.pageIndex === pageIndex).map((p) => p.leaf);
    if (pageLeaves.length === 0) continue;
    const ctx = {
      label: pageLabelConfig(state.label, page),
      variables: state.variables,
      sources: textSourcesOf(page.objects, state.variables),
      ...(measured && measured.size > 0 ? { measured } : {}),
    };
    for (const finding of computePreflight(pageLeaves, ctx, "mm")) {
      // Off-label objects are parked scratch content: the label edge clips
      // them at print/preview time, so neither badge nor gate may warn.
      if (finding.kind === "offLabelOutside" || finding.kind === "offLabelClipped") continue;
      issues.push(toIssue(finding, pageIndex));
    }
  }
  const seen = new Set(issues.map((i) => `${i.objectId}:${i.code}`));
  issues.push(...checkDigitIssues(placed, seen));
  issues.push(...scriptAndTransformIssues(state));
  issues.push(...requiredFieldIssues(state, placed));
  issues.push(...fieldRuleIssues(state, placed));
  const dpi = dpiIssue(state, printer);
  if (dpi) issues.push(dpi);
  issues.push(...capabilityIssues(state, printer));

  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warn");
  return { ok: errors.length === 0, errors, warnings };
}

/** Per-page geometry an auto-fix needs; exported for the fixer and tests. */
export function pageGeometry(state: LocalPreflightState, pageIndex: number) {
  const page = state.pages[pageIndex] ?? state.pages[0];
  if (!page) return null;
  const label = pageLabelConfig(state.label, page);
  const dpmm = effectiveDpmm(label);
  return { label, widthDots: label.widthMm * dpmm, heightDots: label.heightMm * dpmm };
}

/** The translation that brings a bounding box fully inside the label, with
 *  no movement when it already fits. Pure so the one-click fix is testable. */
export function clampDelta(
  box: { x: number; y: number; width: number; height: number },
  widthDots: number,
  heightDots: number,
): { dx: number; dy: number } {
  const dx = box.width >= widthDots
    ? -box.x
    : box.x < 0
      ? -box.x
      : box.x + box.width > widthDots
        ? widthDots - (box.x + box.width)
        : 0;
  const dy = box.height >= heightDots
    ? -box.y
    : box.y < 0
      ? -box.y
      : box.y + box.height > heightDots
        ? heightDots - (box.y + box.height)
        : 0;
  return { dx, dy };
}
