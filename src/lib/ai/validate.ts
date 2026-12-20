import { applyDesignOps, nodesById, type DesignDoc, type DesignOp } from "@lwlabel/core/lib/designOps";
import { designSizeIssue } from "@lwlabel/core/lib/designLimits";
import { parseDesignFile, serializeDesign } from "@lwlabel/core/lib/designFile";
import { generateMultiPageZPL } from "@lwlabel/core/lib/zplGenerator";
import { computeOverlaps, leafBoxesDots } from "@lwlabel/core/lib/objectOverlap";
import { getAllLeaves, pageLabelConfig, type Page } from "@lwlabel/core/types/Group";
import { effectiveDpmm, isDpmm, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import {
  isValidVariableName,
  markerRe,
  nextFreeFnNumber,
  type ColumnMapping,
  type Variable,
} from "@lwlabel/core/types/Variable";
import { CLOCK_BODY_RE } from "@lwlabel/core/types/clockMarker";
import { isControlBody } from "@lwlabel/core/types/controlKey";
import { probeBarcodeFootprint } from "../../store/anchorRepin";
import { buildModifyOpsJsonSchema, buildFieldMappingJsonSchema } from "./opsSchema";
import {
  buildTemplateJsonSchema,
  TEMPLATE_SCHEMA_VERSION,
  type TemplateDocument,
  type TemplateElement,
} from "./templateSchema";

export interface AiValidationContext {
  baseLabel: LabelConfig;
  /** Current open design (used for modify / map_fields tasks). */
  doc: DesignDoc;
  /** Dataset headers currently loaded in the editor (empty when none). */
  datasetHeaders: string[];
}

export type ValidatedAiResult =
  | {
      kind: "create";
      template: TemplateDocument;
      doc: DesignDoc;
      designText: string;
      summary: string[];
      zplChars: number;
      errors: string[];
    }
  | {
      kind: "modify";
      ops: DesignOp[];
      doc: DesignDoc;
      summary: string[];
      zplChars: number;
      errors: string[];
    }
  | {
      kind: "map_fields";
      variables: Variable[];
      mapping: ColumnMapping;
      summary: string[];
      errors: string[];
    };

export type AiValidation = { ok: true; result: ValidatedAiResult } | { ok: false; errors: string[] };

export class AiJsonParseError extends Error {}

/** Models wrap JSON in markdown fences or short prose; be liberal in what we accept. */
function balancedJsonEnd(s: string, start: number): number {
  const open = s[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i += 1) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function parseModelJson(text: string): unknown {
  let s = text.replace(/^\uFEFF/, "").trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = (fence[1] ?? "").trim();
  try {
    const whole = JSON.parse(s) as unknown;
    if (whole !== null && typeof whole === "object") return whole;
  } catch {
    // fall through to scanning: the model may wrap JSON in explanation text
  }
  // Scan balanced objects/arrays instead of slicing from the first "{" to the
  // last "}": prose before or after the answer (e.g. "{占位符}") can contain
  // braces. Pick the largest valid JSON object/array found.
  let best: { length: number; value: unknown } | null = null;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch !== "{" && ch !== "[") continue;
    const end = balancedJsonEnd(s, i);
    if (end < 0) continue;
    const candidate = s.slice(i, end + 1);
    try {
      const value = JSON.parse(candidate) as unknown;
      if (value !== null && typeof value === "object" && (!best || candidate.length >= best.length)) {
        best = { length: candidate.length, value };
      }
      i = end;
    } catch {
      // Keep scanning from the next character so braces in prose are skipped.
    }
  }
  if (best) return best.value;
  throw new AiJsonParseError(`响应里没有找到 JSON 对象（收到 ${text.trim().slice(0, 120) || "空内容"}）`);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function schemaTypeOk(value: unknown, type: string): boolean {
  switch (type) {
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return true;
  }
}

/** Small JSON Schema validator covering exactly the keywords our generated
 *  schemas use. The provider's own structured-output support is a hint, never
 *  the authority: this layer is what makes a model output trustworthy. */
export function validateJsonSchema(
  value: unknown,
  schema: Record<string, unknown>,
  path = "$",
  out: string[] = [],
): string[] {
  if (schema.const !== undefined && !sameValue(value, schema.const)) {
    out.push(`${path}: 必须等于 ${JSON.stringify(schema.const)}`);
    return out;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((v) => sameValue(v, value))) {
    out.push(`${path}: 必须是 ${schema.enum.map((v) => JSON.stringify(v)).join(" / ")} 之一`);
    return out;
  }
  if (Array.isArray(schema.oneOf)) {
    const results = (schema.oneOf as Record<string, unknown>[]).map((branch) =>
      validateJsonSchema(value, branch, path, []),
    );
    const matched = results.filter((r) => r.length === 0).length;
    if (matched === 1) return out;
    if (matched > 1) {
      out.push(`${path}: 同时匹配了多个元素类型，请只保留一种`);
      return out;
    }
    // All branches failed: report the closest branch (usually the right type).
    const closest = results.reduce((a, b) => (a.length <= b.length ? a : b));
    out.push(...closest.slice(0, 6));
    return out;
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? (schema.type as string[]) : [schema.type as string];
    if (!types.some((t) => schemaTypeOk(value, t))) {
      out.push(`${path}: 类型应为 ${types.join("|")}（实际为 ${Array.isArray(value) ? "array" : value === null ? "null" : typeof value}）`);
      return out;
    }
  }
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && [...value].length < schema.minLength) {
      out.push(`${path}: 长度不能小于 ${schema.minLength}`);
    }
    if (typeof schema.maxLength === "number" && [...value].length > schema.maxLength) {
      out.push(`${path}: 长度不能超过 ${schema.maxLength}`);
    }
    if (typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value)) {
      out.push(`${path}: 格式不符合 ${schema.pattern}（实际 ${JSON.stringify(value)}）`);
    }
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      out.push(`${path}: 不能小于 ${schema.minimum}`);
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      out.push(`${path}: 不能大于 ${schema.maximum}`);
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      out.push(`${path}: 至少需要 ${schema.minItems} 项`);
    }
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      out.push(`${path}: 最多 ${schema.maxItems} 项`);
    }
    if (schema.items && typeof schema.items === "object" && !Array.isArray(schema.items)) {
      value.forEach((item, i) =>
        validateJsonSchema(item, schema.items as Record<string, unknown>, `${path}[${i}]`, out),
      );
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    for (const req of (schema.required ?? []) as string[]) {
      if (!Object.hasOwn(obj, req) || obj[req] === undefined) {
        out.push(`${path}: 缺少必填字段 "${req}"`);
      }
    }
    for (const [key, val] of Object.entries(obj)) {
      if (val === undefined) continue;
      if (Object.hasOwn(props, key)) {
        const sub = props[key];
        if (sub) validateJsonSchema(val, sub, `${path}.${key}`, out);
      } else if (schema.additionalProperties === false) {
        out.push(`${path}: 不允许出现字段 "${key}"`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        validateJsonSchema(val, schema.additionalProperties as Record<string, unknown>, `${path}.${key}`, out);
      }
    }
  }
  return out;
}

function markerNamesIn(value: unknown, out: Set<string>): void {
  if (typeof value === "string") {
    for (const m of value.matchAll(markerRe())) {
      const body = m[1] ?? "";
      if (body && !CLOCK_BODY_RE.test(body) && !isControlBody(body)) out.add(body);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) markerNamesIn(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      // Only free-text content can carry variable markers; structural fields cannot.
      if (key === "content") markerNamesIn(val, out);
      else if (typeof val === "string" && val.includes("«")) markerNamesIn(val, out);
      else if (val && typeof val === "object") markerNamesIn(val, out);
    }
  }
}

function checkMarkers(value: unknown, variableNames: ReadonlySet<string>, where: string, errors: string[]): void {
  const names = new Set<string>();
  markerNamesIn(value, names);
  for (const name of names) {
    if (!variableNames.has(name)) {
      errors.push(`${where}: 内容引用了未声明的变量 «${name}»，请先在 variables 中声明`);
    }
  }
}

/** Markers in the finished document that no final variable declares. */
function unresolvedMarkerIssues(doc: DesignDoc): { key: string; message: string }[] {
  const names = new Set(doc.variables.map((v) => v.name));
  const issues: { key: string; message: string }[] = [];
  doc.pages.forEach((page, pageIndex) => {
    for (const leaf of getAllLeaves(page.objects)) {
      const found = new Set<string>();
      markerNamesIn(leaf.props, found);
      for (const name of found) {
        if (names.has(name)) continue;
        issues.push({
          key: `${pageIndex}\u0000${leaf.id}\u0000${name}`,
          message: `元素 "${leaf.id}": 内容引用了未声明的变量 «${name}»，请先在 variables 中声明`,
        });
      }
    }
  });
  return issues;
}

function boxContains(outer: { x: number; y: number; width: number; height: number }, inner: { x: number; y: number; width: number; height: number }): boolean {
  const t = 1.5;
  return outer.x <= inner.x + t && outer.y <= inner.y + t && outer.x + outer.width >= inner.x + inner.width - t && outer.y + outer.height >= inner.y + inner.height - t;
}

type LeafBox = ReturnType<typeof leafBoxesDots>[number];
interface OverlapHit {
  pageIndex: number;
  a: string;
  b: string;
  width: number;
  height: number;
}

function pageGeometry(doc: DesignDoc, pageIndex: number) {
  const page = doc.pages[pageIndex];
  if (!page) return null;
  const pageLabel = pageLabelConfig(doc.label, page);
  const widthDots = Math.round(pageLabel.widthMm * effectiveDpmm(pageLabel));
  const heightDots = Math.round(pageLabel.heightMm * effectiveDpmm(pageLabel));
  const leaves = getAllLeaves(page.objects);
  const byId = new Map(leaves.map((l) => [l.id, l]));
  const order = new Map(leaves.map((l, i) => [l.id, i]));
  const boxes = leafBoxesDots(leaves, { label: pageLabel, variables: doc.variables });
  return { widthDots, heightDots, byId, order, boxes };
}

function collectOverlaps(doc: DesignDoc, pageIndexes: number[]): OverlapHit[] {
  const hits: OverlapHit[] = [];
  for (const pageIndex of pageIndexes) {
    const info = pageGeometry(doc, pageIndex);
    if (!info) continue;
    const { byId, order, boxes } = info;
    const covers = (outer: LeafBox, inner: LeafBox): boolean => {
      const obj = byId.get(outer.id);
      if (!obj || obj.type !== "box" || !boxContains(outer.box, inner.box)) return false;
      const filled = (obj as { props?: { filled?: unknown } }).props?.filled === true;
      // An unfilled outline never hides what it contains; a filled box is
      // opaque and only counts as a background when drawn below the element.
      return !filled || (order.get(outer.id) ?? 0) < (order.get(inner.id) ?? -1);
    };
    const overlaps = computeOverlaps(boxes, 50, (a, b) => !(covers(a, b) || covers(b, a)));
    for (const o of overlaps) {
      hits.push({ pageIndex, a: o.a, b: o.b, width: o.width, height: o.height });
    }
  }
  return hits;
}

function overlapPairKey(pageIndex: number, a: string, b: string): string {
  const [first, second] = a < b ? [a, b] : [b, a];
  return `${pageIndex}\u0000${first}\u0000${second}`;
}

/** Out-of-bounds and overlap checks on the pages actually touched. Intentional
 *  frames/backgrounds (a box fully containing another element) are not
 *  overlaps. For modify, only overlaps not already present in `beforeDoc` are
 *  reported, so pre-existing layered artwork does not block unrelated edits. */
function geometryErrors(doc: DesignDoc, pageIndexes: number[], beforeDoc?: DesignDoc): string[] {
  const errors: string[] = [];
  for (const pageIndex of pageIndexes) {
    const info = pageGeometry(doc, pageIndex);
    if (!info) continue;
    const { widthDots, heightDots, byId, boxes } = info;
    for (const { id, box } of boxes) {
      const eps = 0.5;
      if (box.x < -eps || box.y < -eps || box.x + box.width > widthDots + eps || box.y + box.height > heightDots + eps) {
        const obj = byId.get(id);
        errors.push(
          `元素 "${id}"（${obj?.type ?? "?"}）越界：位置 x=${Math.round(box.x)}, y=${Math.round(box.y)}, 尺寸 ${Math.round(box.width)}×${Math.round(box.height)} dots，` +
            `标签范围 0..${widthDots} × 0..${heightDots} dots`,
        );
      }
    }
  }
  const ignored = beforeDoc
    ? new Set(collectOverlaps(beforeDoc, pageIndexes).map((o) => overlapPairKey(o.pageIndex, o.a, o.b)))
    : new Set<string>();
  const overlaps = collectOverlaps(doc, pageIndexes).filter(
    (o) => !ignored.has(overlapPairKey(o.pageIndex, o.a, o.b)),
  );
  for (const o of overlaps.slice(0, 12)) {
    errors.push(`元素 "${o.a}" 与 "${o.b}" 重叠约 ${Math.round(o.width)}×${Math.round(o.height)} dots，请调整位置或尺寸`);
  }
  if (overlaps.length > 12) errors.push(`……另有 ${overlaps.length - 12} 处重叠未列出`);
  return errors;
}

/** LWLabel's own emit pipeline as the render check: serialize -> parse ->
 *  generate ZPL for every page. A throw or invalid serialization fails the
 *  candidate before it reaches the canvas. */
function renderCheck(doc: DesignDoc): { ok: true; zplChars: number } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  let text: string;
  try {
    text = serializeDesign(doc.label, doc.pages, doc.variables, doc.columnMapping);
  } catch (e) {
    return { ok: false, errors: [`保存结构生成失败：${e instanceof Error ? e.message : String(e)}`] };
  }
  const parsed = parseDesignFile(text);
  if (!parsed.ok) {
    const detail = parsed.issues?.length ? `（${parsed.issues.slice(0, 3).join("；")}）` : "";
    return { ok: false, errors: [`LWLabel 设计文件校验失败：${parsed.error}${detail}`] };
  }
  let total = 0;
  try {
    const zpl = generateMultiPageZPL(doc.label, doc.pages, doc.variables);
    const blocks = zpl.split("^XA").length - 1;
    if (!zpl || !zpl.includes("^XA") || blocks < doc.pages.length) {
      errors.push(`渲染校验未生成有效 ZPL（期望 ${doc.pages.length} 页，实际 ${blocks} 页）`);
    } else {
      total = zpl.length;
    }
  } catch (e) {
    errors.push(`渲染校验失败：${e instanceof Error ? e.message : String(e)}`);
  }
  return errors.length === 0 ? { ok: true, zplChars: total } : { ok: false, errors };
}

function valueBrief(v: unknown, max = 48): string {
  const s = typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v);
  if (s === undefined) return "undefined";
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function findNodeInDoc(doc: DesignDoc, id: string): { type: string; x: number; y: number; props: Record<string, unknown> } | null {
  for (const page of doc.pages) {
    const node = nodesById(page.objects).get(id);
    if (node && !("children" in node && Array.isArray((node as { children?: unknown }).children))) {
      return node as unknown as { type: string; x: number; y: number; props: Record<string, unknown> };
    }
  }
  return null;
}

function summarizeOps(
  before: DesignDoc,
  ops: readonly DesignOp[],
  result: { doc: DesignDoc; assignedIds: ReadonlyMap<number, string> },
): string[] {
  const out: string[] = [];
  for (const [index, op] of ops.entries()) {
    if (op.op === "add") {
      const id = result.assignedIds.get(index) ?? op.object.id ?? "新对象";
      const node = findNodeInDoc(result.doc, id);
      const p = node?.props ?? op.object.props ?? {};
      const brief = typeof p.content === "string" ? ` content=${valueBrief(p.content)}` : p.cells ? " 表格内容" : "";
      out.push(`新增 ${id}（${op.object.type}）@ (${Math.round(node?.x ?? op.object.x)}, ${Math.round(node?.y ?? op.object.y)})${brief}`);
    } else if (op.op === "remove") {
      const old = findNodeInDoc(before, op.id);
      out.push(`删除 ${op.id}${old ? `（${old.type}）` : ""}`);
    } else if (op.op === "update") {
      const old = findNodeInDoc(before, op.id);
      const next = findNodeInDoc(result.doc, op.id);
      const changes: string[] = [];
      if (old && next) {
        if (old.x !== next.x) changes.push(`x ${Math.round(old.x)} → ${Math.round(next.x)}`);
        if (old.y !== next.y) changes.push(`y ${Math.round(old.y)} → ${Math.round(next.y)}`);
        const keys = new Set([...Object.keys(old.props ?? {}), ...Object.keys(next.props ?? {})]);
        for (const key of Object.keys(op.props ?? {})) keys.add(key);
        for (const key of keys) {
          const a = old.props?.[key];
          const b = next.props?.[key];
          if (!sameValue(a, b)) changes.push(`${key} ${valueBrief(a, 24)} → ${valueBrief(b, 24)}`);
        }
      }
      out.push(`修改 ${op.id}${changes.length ? `：${changes.join("，")}` : ""}`);
    } else if (op.op === "addVariable") {
      out.push(`新增变量 «${op.variable.name}»${op.variable.defaultValue ? ` 默认值 ${valueBrief(op.variable.defaultValue, 24)}` : ""}`);
    } else if (op.op === "updateVariable") {
      const bits: string[] = [];
      if (op.newName) bits.push(`重命名为 «${op.newName}»`);
      if (op.defaultValue !== undefined) bits.push(`默认值 → ${valueBrief(op.defaultValue, 24)}`);
      if (op.comment !== undefined) bits.push("更新说明");
      out.push(`修改变量 «${op.name}»${bits.length ? `：${bits.join("，")}` : ""}`);
    } else if (op.op === "removeVariable") {
      out.push(`删除变量 «${op.name}»`);
    }
  }
  return out;
}

/** Compile a validated template document into LWLabel's DesignDoc via the same
 *  DesignOp reducer the editor uses, then validate geometry + render. */
function validateTemplateCreate(template: TemplateDocument, ctx: AiValidationContext): AiValidation {
  const errors: string[] = [];
  const base = ctx.baseLabel;
  const dpmm = template.paper.dpmm && isDpmm(template.paper.dpmm) ? template.paper.dpmm : isDpmm(base.dpmm) ? base.dpmm : 8;

  if (!Array.isArray(template.elements) || template.elements.length === 0) {
    return { ok: false, errors: ["elements 不能为空，至少需要一个 text / code128 / qrcode / table 等元素"] };
  }
  const ids = new Set<string>();
  const varNames = new Set<string>();
  if (template.variables) {
    for (const v of template.variables) {
      const name = v.name.trim();
      if (!isValidVariableName(name)) errors.push(`变量名 "${v.name}" 不合法（不能含 « » 或换行，不能是时钟/控制键保留字）`);
      if (varNames.has(name)) errors.push(`变量名 "${name}" 重复`);
      varNames.add(name);
    }
  }
  for (const el of template.elements as TemplateElement[]) {
    if (ids.has(el.id)) errors.push(`元素 id "${el.id}" 重复，命名规则要求全标签唯一`);
    ids.add(el.id);
  }

  const ops: DesignOp[] = [];
  for (const v of template.variables ?? []) {
    ops.push({
      op: "addVariable",
      variable: {
        name: v.name.trim(),
        defaultValue: v.defaultValue ?? "",
        ...(v.comment ? { comment: v.comment } : {}),
      },
    });
  }
  for (const el of template.elements) {
    const props: Record<string, unknown> = { ...(el.props ?? {}) };
    if (el.binding) {
      const bind = el.binding.trim();
      if (!varNames.has(bind)) errors.push(`元素 "${el.id}" 的 binding "${el.binding}" 没有在 variables 中声明`);
      if (el.type !== "table" && el.type !== "box" && el.type !== "line") {
        if (typeof props.content !== "string" || props.content.trim() === "") {
          props.content = `«${bind}»`;
        }
      }
    }
    if (el.type === "table") {
      const cells = props.cells;
      if (cells !== undefined) {
        if (!Array.isArray(cells) || cells.some((row) => !Array.isArray(row) || row.some((c) => typeof c !== "string"))) {
          errors.push(`元素 "${el.id}" 的 props.cells 必须是二维字符串数组`);
        } else {
          const rowCount = cells.length;
          const colCount = Math.max(0, ...cells.map((r) => r.length));
          if (cells.some((r) => r.length !== colCount)) errors.push(`元素 "${el.id}" 的 cells 每行列数必须一致`);
          if (props.rows === undefined) props.rows = rowCount;
          if (props.cols === undefined) props.cols = colCount;
          if (props.rows !== rowCount || props.cols !== colCount) {
            errors.push(`元素 "${el.id}" 的 cells 尺寸 ${rowCount}×${colCount} 与 rows=${String(props.rows)} / cols=${String(props.cols)} 不一致`);
          }
        }
      }
    }
    ops.push({
      op: "add",
      object: {
        id: el.id,
        type: el.type,
        x: Math.round(el.x),
        y: Math.round(el.y),
        ...(el.positionType ? { positionType: el.positionType } : {}),
        ...(el.fieldJustify ? { fieldJustify: el.fieldJustify } : {}),
        props,
      },
    });
  }
  if (errors.length > 0) return { ok: false, errors };

  const newLabel: LabelConfig = {
    widthMm: template.paper.widthMm,
    heightMm: template.paper.heightMm,
    dpmm,
    autoLength: false,
  };
  const blank: DesignDoc = { label: newLabel, pages: [{ objects: [] } as Page], variables: [], columnMapping: null };
  const applied = applyDesignOps(blank, ops, probeBarcodeFootprint);
  if (!applied.ok) {
    return { ok: false, errors: applied.errors.map((e) => `第 ${(applied.opIndex ?? 0) + 1} 个操作：${e}`) };
  }
  const sizeIssue = designSizeIssue(applied.doc.pages);
  if (sizeIssue) return { ok: false, errors: [sizeIssue] };

  // Field mapping: column -> variable name becomes variable.id -> header.
  let columnMapping: ColumnMapping | null = null;
  const mapping = template.fieldMapping ?? {};
  const headerSnapshot: string[] = [];
  if (Object.keys(mapping).length > 0) {
    const bindings: Record<string, string> = {};
    for (const [column, varName] of Object.entries(mapping)) {
      const name = String(varName).trim();
      if (!varNames.has(name)) {
        errors.push(`fieldMapping 列 "${column}" 指向未声明的变量 "${name}"`);
        continue;
      }
      if (ctx.datasetHeaders.length > 0 && !ctx.datasetHeaders.includes(column)) {
        errors.push(`fieldMapping 列 "${column}" 不在当前数据源中；可用列：${ctx.datasetHeaders.join("、")}`);
        continue;
      }
      const variable = applied.doc.variables.find((v) => v.name === name);
      if (!variable) {
        errors.push(`fieldMapping 找不到变量 "${name}"`);
        continue;
      }
      bindings[variable.id] = column;
      if (!headerSnapshot.includes(column)) headerSnapshot.push(column);
    }
    columnMapping = { bindings, headerSnapshot };
  }
  const doc: DesignDoc = { ...applied.doc, label: newLabel, columnMapping };

  // Marker check on everything the model just wrote.
  const resultVarNames = new Set(doc.variables.map((v) => v.name));
  for (const page of doc.pages) {
    for (const leaf of getAllLeaves(page.objects)) {
      checkMarkers(leaf.props, resultVarNames, `元素 "${leaf.id}"`, errors);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  errors.push(...geometryErrors(doc, [0]));
  if (errors.length > 0) return { ok: false, errors };
  const rendered = renderCheck(doc);
  if (!rendered.ok) return { ok: false, errors: rendered.errors };

  const typeCounts = new Map<string, number>();
  for (const el of template.elements) typeCounts.set(el.type, (typeCounts.get(el.type) ?? 0) + 1);
  const typeSummary = [...typeCounts.entries()].map(([t, n]) => `${t}×${n}`).join("、");
  const summary = [
    `新建标签「${template.name}」：${template.paper.widthMm}×${template.paper.heightMm} mm，${dpmm} dots/mm`,
    `共 ${template.elements.length} 个元素：${typeSummary}`,
    ...(doc.variables.length > 0 ? [`变量 ${doc.variables.length} 个：${doc.variables.map((v) => v.name).join("、")}`] : []),
    ...(columnMapping ? [`字段映射 ${Object.keys(columnMapping.bindings).length} 条`] : []),
    `LWLabel 渲染校验通过（ZPL ${rendered.zplChars} 字符）`,
  ];
  const designText = serializeDesign(doc.label, doc.pages, doc.variables, doc.columnMapping);
  return { ok: true, result: { kind: "create", template, doc, designText, summary, zplChars: rendered.zplChars, errors: [] } };
}

function validateModifyOps(raw: Record<string, unknown>, ctx: AiValidationContext): AiValidation {
  const errors: string[] = [];
  if (!Array.isArray(raw.ops) || raw.ops.length === 0) {
    return { ok: false, errors: ["ops 不能为空"] };
  }
  const ops = raw.ops as DesignOp[];
  const before = ctx.doc;
  // Check markers written by the ops before running them against the doc.
  const afterVarNames = new Set(before.variables.map((v) => v.name));
  for (const op of ops) {
    if (op.op === "addVariable") afterVarNames.add(op.variable.name.trim());
    if (op.op === "updateVariable" && op.newName) afterVarNames.add(op.newName.trim());
  }
  for (const [i, op] of ops.entries()) {
    if (op.op === "add") {
      const obj = op.object as { props?: Record<string, unknown> };
      if (obj.props) checkMarkers(obj.props, afterVarNames, `第 ${i + 1} 个操作 add`, errors);
    } else if (op.op === "update" && op.props) {
      checkMarkers(op.props, afterVarNames, `第 ${i + 1} 个操作 update ${op.id}`, errors);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const applied = applyDesignOps(before, ops, probeBarcodeFootprint);
  if (!applied.ok) {
    return { ok: false, errors: applied.errors.map((e) => `${applied.opIndex !== undefined ? `第 ${applied.opIndex + 1} 个操作：` : ""}${e}`) };
  }
  const sizeIssue = designSizeIssue(applied.doc.pages);
  if (sizeIssue) return { ok: false, errors: [sizeIssue] };

  // Variable renames/removals can strand markers written by an earlier op in
  // the same batch; re-check the finished document, ignoring pre-existing
  // unresolved markers that these ops did not introduce.
  const beforeMarkerKeys = new Set(unresolvedMarkerIssues(before).map((i) => i.key));
  const freshMarkers = unresolvedMarkerIssues(applied.doc).filter((i) => !beforeMarkerKeys.has(i.key));
  for (const issue of freshMarkers.slice(0, 12)) errors.push(issue.message);
  if (freshMarkers.length > 12) errors.push(`……另有 ${freshMarkers.length - 12} 处变量引用错误未列出`);
  if (errors.length > 0) return { ok: false, errors };

  const touchedPages = new Set<number>([...applied.touched, ...applied.edited]);
  const pagesToCheck = [...touchedPages].filter((i) => i >= 0 && i < applied.doc.pages.length);
  errors.push(...geometryErrors(applied.doc, pagesToCheck, before));
  if (errors.length > 0) return { ok: false, errors };
  const rendered = renderCheck(applied.doc);
  if (!rendered.ok) return { ok: false, errors: rendered.errors };

  const summary = summarizeOps(before, ops, applied);
  summary.push(`LWLabel 渲染校验通过（ZPL ${rendered.zplChars} 字符）`);
  return {
    ok: true,
    result: { kind: "modify", ops, doc: applied.doc, summary, zplChars: rendered.zplChars, errors: [] },
  };
}

function validateMapping(raw: Record<string, unknown>, ctx: AiValidationContext): AiValidation {
  const errors: string[] = [];
  const mappings = raw.mappings as { variable: string; column: string }[];
  const newVars = ((raw.newVariables ?? []) as { name: string; defaultValue?: string; comment?: string }[]).map(
    (v) => ({ ...v, name: v.name.trim() }),
  );
  if (ctx.datasetHeaders.length === 0) {
    return { ok: false, errors: ["当前没有加载数据源，无法做字段映射；请先在“数据/连接数据”中加载 CSV、Excel 或数据库表"] };
  }
  const headers = new Set(ctx.datasetHeaders);
  const existing = ctx.doc.variables;
  const existingNames = new Set(existing.map((v) => v.name));
  const newNames = new Set<string>();
  for (const nv of newVars) {
    if (!isValidVariableName(nv.name)) errors.push(`新增变量名 "${nv.name}" 不合法`);
    if (existingNames.has(nv.name) || newNames.has(nv.name)) errors.push(`新增变量 "${nv.name}" 与已有变量重名`);
    newNames.add(nv.name);
  }
  const seenColumns = new Map<string, string>();
  const seenVariables = new Map<string, string>();
  for (const m of mappings) {
    if (!headers.has(m.column)) errors.push(`数据列 "${m.column}" 不存在；可用列：${ctx.datasetHeaders.join("、")}`);
    if (!existingNames.has(m.variable) && !newNames.has(m.variable)) {
      errors.push(`映射引用了未声明的变量 "${m.variable}"，请放进 newVariables 或复用现有变量`);
    }
    const prevColumn = seenColumns.get(m.column);
    if (prevColumn && prevColumn !== m.variable) errors.push(`数据列 "${m.column}" 同时映射给了多个变量（${prevColumn} / ${m.variable}）`);
    seenColumns.set(m.column, m.variable);
    const prevVariableColumn = seenVariables.get(m.variable);
    if (prevVariableColumn !== undefined) {
      errors.push(`变量 "${m.variable}" 被重复映射（${prevVariableColumn} / ${m.column}）`);
    }
    seenVariables.set(m.variable, m.column);
  }
  if (errors.length > 0) return { ok: false, errors };

  const usedFn = existing.map((v) => v.fnNumber);
  let nextId = 1;
  const variables: Variable[] = [...existing];
  const added: Variable[] = [];
  for (const nv of newVars) {
    const fn = nextFreeFnNumber(usedFn);
    if (fn === null) {
      return { ok: false, errors: ["^FN 变量槽位已满（最多 99 个变量）"] };
    }
    usedFn.push(fn);
    let id = `ai-var-${Date.now().toString(36)}-${nextId++}`;
    while (variables.some((v) => v.id === id) || added.some((v) => v.id === id)) id += "x";
    const v: Variable = {
      id,
      name: nv.name,
      fnNumber: fn,
      defaultValue: nv.defaultValue ?? "",
      ...(nv.comment ? { comment: nv.comment } : {}),
    };
    variables.push(v);
    added.push(v);
  }
  const bindings: Record<string, string> = { ...(ctx.doc.columnMapping?.bindings ?? {}) };
  for (const m of mappings) {
    const variable = variables.find((v) => v.name === m.variable);
    if (!variable) {
      return { ok: false, errors: [`映射找不到变量 "${m.variable}"`] };
    }
    bindings[variable.id] = m.column;
  }
  const headerSnapshot = [...ctx.datasetHeaders];
  const mapping: ColumnMapping = { bindings, headerSnapshot };
  const summary = mappings.map((m) => `${m.variable} ← 数据列「${m.column}」`);
  if (added.length > 0) summary.unshift(`新增变量：${added.map((v) => v.name).join("、")}`);
  return { ok: true, result: { kind: "map_fields", variables, mapping, summary, errors: [] } };
}

/** Parse + validate a model response for the chosen task. All errors are
 *  collected in user-visible form so they can be fed back to the model. */
export function validateAiOutput(
  task: "create" | "modify" | "map_fields",
  rawText: string,
  ctx: AiValidationContext,
): AiValidation {
  let parsed: unknown;
  try {
    parsed = parseModelJson(rawText);
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
  }
  const schema = task === "create" ? buildTemplateJsonSchema() : task === "modify" ? buildModifyOpsJsonSchema() : buildFieldMappingJsonSchema();
  const schemaErrors = validateJsonSchema(parsed, schema);
  if (schemaErrors.length > 0) {
    if (task === "map_fields") {
      return { ok: false, errors: [`字段映射 JSON 不符合 schema：${schemaErrors.join("；")}`] };
    }
    return { ok: false, errors: [`JSON 不符合 ${task === "create" ? "模板" : "变更操作"} schema：${schemaErrors.slice(0, 12).join("；")}`] };
  }
  const obj = parsed as Record<string, unknown>;
  if (task === "create") {
    const template = obj as unknown as TemplateDocument;
    if (template.schemaVersion !== TEMPLATE_SCHEMA_VERSION) {
      return { ok: false, errors: [`schemaVersion 必须为 ${TEMPLATE_SCHEMA_VERSION}`] };
    }
    return validateTemplateCreate(template, ctx);
  }
  if (task === "modify") return validateModifyOps(obj, ctx);
  return validateMapping(obj, ctx);
}

/** Extract the JSON object from a raw response for manual editing fallback. */
export function prettyRawJson(raw: string): string {
  try {
    return JSON.stringify(parseModelJson(raw), null, 2);
  } catch {
    return raw.trim();
  }
}