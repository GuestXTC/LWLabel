import { parseGs1ToSegments, segmentsToContent } from "@lwlabel/core/lib/gs1";
import { currentValidationContext, runVisionTemplateTask } from "./ai/engine";
import { validateAiOutput, type ValidatedAiResult } from "./ai/validate";
import type { TemplateDocument, TemplateElement, TemplateVariableDef } from "./ai/templateSchema";
import type { AiConfig } from "./ai/types";
import { extractPdfLayout, type PdfLayout, type PdfTextItem } from "./legacyRestorePdf";

export type RestoreDpmm = 6 | 8 | 12 | 24;

/** Label keywords that usually mark a variable field in legacy layouts. */
const VARIABLE_LABEL_RULES: readonly { re: RegExp; name: string; comment: string }[] = [
  { re: /批\s*号|批\s*次|\bLOT\b|\bBATCH\b/i, name: "lot", comment: "批号" },
  { re: /序列号|序号|\bS\/?N\b|\bSERIAL\b/i, name: "sn", comment: "序列号" },
  { re: /有效期|失效|到期|\bEXP\b|\bEXPIRY\b|\bUSE BY\b/i, name: "expiry", comment: "有效期" },
  { re: /生产日期|制造日期|生产|\bMFG\b|\bMFD\b|\bPROD\b/i, name: "mfgDate", comment: "生产日期" },
  { re: /数\s*量|\bQTY\b|\bQTY\./i, name: "qty", comment: "数量" },
  { re: /料\s*号|\bSKU\b|\bP\/?N\b|\bPART\b/i, name: "sku", comment: "料号" },
  { re: /型\s*号|\bMODEL\b|\bTYPE\b/i, name: "model", comment: "型号" },
  { re: /规\s*格|\bSPEC\b/i, name: "spec", comment: "规格" },
  { re: /品\s*名|名\s*称|\bNAME\b|\bDESC\b/i, name: "name", comment: "品名" },
  { re: /价\s*格|\bPRICE\b/i, name: "price", comment: "价格" },
  { re: /重\s*量|\bWEIGHT\b|\bN\.?W\.?\b|\bG\.?W\.?\b/i, name: "weight", comment: "重量" },
  { re: /电\s*话|\bTEL\b|\bPHONE\b/i, name: "phone", comment: "电话" },
  { re: /地\s*址|\bADDR(?:ESS)?\b/i, name: "address", comment: "地址" },
  { re: /产\s*地|原产地|\bORIGIN\b/i, name: "origin", comment: "产地" },
];

export interface RestoreOptions {
  name: string;
  widthMm: number;
  heightMm: number;
  dpmm?: RestoreDpmm;
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

/** Split "批号：20261219" / "LOT  20261219" into prefix + value when the
 *  prefix looks like a known field label. */
export function splitVariableField(
  text: string,
  existingNames: Set<string>,
): { prefix: string; placeholder: string; variable: TemplateVariableDef } | null {
  const trimmed = text.trim();
  if (trimmed.startsWith("(")) return null;
  const m = /^([^:：]{1,16})[:：]\s*(.+)$/.exec(trimmed) ?? /^(\S[^:：]{0,15}?)\s{2,}(.+)$/.exec(trimmed);
  if (!m) return null;
  const prefixRaw = m[1] ?? "";
  const value = (m[2] ?? "").trim();
  if (!value || value.length > 40) return null;
  const rule = VARIABLE_LABEL_RULES.find((r) => r.re.test(prefixRaw));
  if (!rule) return null;
  let name = rule.name;
  for (let i = 2; existingNames.has(name); i++) name = `${rule.name}${i}`;
  existingNames.add(name);
  const sep = trimmed.slice(prefixRaw.length, trimmed.length - value.length);
  return {
    prefix: prefixRaw + sep,
    placeholder: `«${name}»`,
    variable: { name, defaultValue: value, comment: rule.comment },
  };
}

function looksLikeBarcodeText(text: string): boolean {
  const t = text.trim();
  if (/\s/.test(t)) return false;
  if (/[^\x20-\x7e]/.test(t)) return false;
  if (!/^[A-Za-z0-9._\-/+#]+$/.test(t)) return false;
  if (/^\d+$/.test(t)) return t.length === 8 || t.length === 12 || t.length === 13 || t.length === 14 || (t.length >= 6 && t.length <= 20);
  return t.length >= 8;
}

/** Turn a positioned PDF text layout into a schema-v1 TemplateDocument. */
export function templateFromPdfLayout(layout: PdfLayout, opts: RestoreOptions): TemplateDocument {
  const dpmm = opts.dpmm ?? 8;
  const widthDots = Math.round(opts.widthMm * dpmm);
  const heightDots = Math.round(opts.heightMm * dpmm);
  const elements: TemplateElement[] = [];
  const variables: TemplateVariableDef[] = [];
  const usedNames = new Set<string>();
  let seq = 0;

  for (const item of layout.items) {
    const text = item.text.trim();
    if (!text) continue;
    const x = clampInt(item.xMm * dpmm, 0, Math.max(0, widthDots - 10));
    const y = clampInt(item.yMm * dpmm, 0, Math.max(0, heightDots - 10));
    const fontDots = clampInt(item.fontSizeMm * dpmm, 12, Math.max(12, heightDots));
    const id = `restored-${++seq}`;

    const gs1Segs = text.startsWith("(") ? parseGs1ToSegments(text) : null;
    if (gs1Segs && gs1Segs.length >= 2) {
      elements.push({
        id,
        type: "datamatrix",
        x,
        y,
        props: { content: segmentsToContent(gs1Segs), gs1: true, dimension: 4 },
      });
      continue;
    }
    if (looksLikeBarcodeText(text) && fontDots * text.length < widthDots * 1.6) {
      const isDigits13 = /^\d{13}$/.test(text);
      if (isDigits13) {
        elements.push({ id, type: "ean13", x, y, props: { content: text, height: Math.max(40, fontDots * 2), moduleWidth: 2, printInterpretation: true } });
      } else {
        elements.push({ id, type: "code128", x, y, props: { content: text, height: Math.max(40, fontDots * 2), moduleWidth: 2, printInterpretation: true } });
      }
      continue;
    }

    const variableHit = splitVariableField(text, usedNames);
    if (variableHit) {
      variables.push(variableHit.variable);
      elements.push({
        id,
        type: "text",
        x,
        y,
        props: { content: variableHit.prefix + variableHit.placeholder, fontHeight: fontDots, fontWidth: 0 },
      });
    } else {
      elements.push({ id, type: "text", x, y, props: { content: text, fontHeight: fontDots, fontWidth: 0 } });
    }
  }

  return {
    schemaVersion: 1,
    name: opts.name,
    paper: { widthMm: opts.widthMm, heightMm: opts.heightMm, dpmm },
    elements,
    variables,
  };
}

export interface PdfRestoreResult {
  ok: boolean;
  layout: PdfLayout;
  doc?: TemplateDocument;
  /** Serialized design ready for openDocument / validateAiOutput. */
  designText?: string;
  errors: string[];
}

/** Parse a PDF locally (text layer only) and validate the restored template. */
export function restorePdfTemplate(bytes: Uint8Array, opts: Partial<RestoreOptions> & { name?: string } = {}): PdfRestoreResult {
  const layout = extractPdfLayout(bytes);
  if (!layout.hasText) {
    return {
      ok: false,
      layout,
      errors: ["PDF 中没有可提取的文字层（可能是扫描件或纯图片）。扫描类 PDF 请改用「图片还原」。"],
    };
  }
  const doc = templateFromPdfLayout(layout, {
    name: opts.name ?? "还原模板",
    widthMm: opts.widthMm ?? layout.widthMm,
    heightMm: opts.heightMm ?? layout.heightMm,
    dpmm: opts.dpmm ?? 8,
  });
  const designText = JSON.stringify(doc);
  const validation = validateAiOutput("create", designText, currentValidationContext());
  if (!validation.ok) {
    return { ok: false, layout, errors: validation.errors };
  }
  if (validation.result.kind !== "create") {
    return { ok: false, layout, errors: ["校验结果不是新建模板"] };
  }
  return { ok: true, layout, doc, designText: validation.result.designText, errors: [] };
}

/** Run the vision model on an image data URL and validate the returned template. */
export async function restoreImageWithAi(
  imageDataUrl: string,
  config: AiConfig,
  opts: { widthMm: number; heightMm: number; dpmm?: RestoreDpmm },
): Promise<{ ok: true; designText: string; result: ValidatedAiResult } | { ok: false; errors: string[] }> {
  const prompt = buildImageRestorePrompt(opts.widthMm, opts.heightMm, opts.dpmm ?? 8);
  const run = await runVisionTemplateTask(prompt, imageDataUrl, config);
  if (!run.ok) return { ok: false, errors: run.errors };
  if (run.result.kind !== "create") return { ok: false, errors: ["模型返回的不是新建模板结果"] };
  return { ok: true, designText: run.result.designText, result: run.result };
}

/** Build a compact prompt for the vision model to restore a label image. */
export function buildImageRestorePrompt(widthMm: number, heightMm: number, dpmm: RestoreDpmm = 8): string {
  return [
    "你是标签版面还原助手。请分析这张旧标签图片，把它还原为 LWLabel 的 TemplateDocument JSON。",
    `- 纸张尺寸：宽 ${widthMm}mm，高 ${heightMm}mm，分辨率 ${dpmm} dpmm。`,
    "- 所有坐标、字号、条码高度均以点（dots）为单位，原点在左上角；1mm = dpmm 点。",
    "- 按图片中的位置放置 text / code128 / ean13 / qrcode / datamatrix / box / line 元素，不要重叠。",
    "- 文本尽量分字段：固定的说明文字写死；批号、有效期、序列号、料号、数量、价格等可变内容放到 variables，并在 content 中用 «变量名» 占位。",
    "- 读到 GS1/UDI 字符串（如 (01)...(17)...(10)...(21)...）时，用 datamatrix 且 gs1=true，content 为原始 GS1 内容。",
    "- 看不清的内容不要编造；可省略装饰线条，但保留主要文字和条码。",
    "- 只输出一个 JSON 对象，不要 Markdown 代码块或解释。",
  ].join("\n");
}

/** Validate a vision model's raw JSON reply as a create-template result. */
export function validateRestoredTemplateJson(raw: string): { ok: true; result: Extract<ValidatedAiResult, { kind: "create" }> } | { ok: false; errors: string[] } {
  const validation = validateAiOutput("create", raw, currentValidationContext());
  if (!validation.ok) return { ok: false, errors: validation.errors };
  if (validation.result.kind !== "create") return { ok: false, errors: ["模型返回的不是新建模板结果"] };
  return { ok: true, result: validation.result };
}

/** Collect text items for preview/tests. */
export function restoredItemSummary(items: readonly PdfTextItem[]): string {
  return items.map((i) => i.text).join(" | ");
}