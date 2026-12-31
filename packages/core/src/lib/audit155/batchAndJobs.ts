import type { LabelConfig } from "../../types/LabelConfig";
import { mmToDots } from "../coordinates";
import { toRoman } from "./serialTextHelpers";

/** #348 #349 批次间切刀/分页标记与批次头尾封条标签。 */
export interface BatchSeparatorOptions {
  triggerMode: "byField" | "everyN";
  batchField?: string;
  everyN?: number;
  insertHeader?: boolean;
  insertFooter?: boolean;
  insertBetween?: boolean;
  cutBetween?: boolean;
  separatorTitle?: string;
}

export interface BatchPlanEntry {
  kind: "record" | "header" | "separator" | "footer";
  /** Index into original dataset row for 'record', else the preceding/next batch row context. */
  rowIndex: number;
  batchIndex: number;
  batchKey: string;
  textLines: string[];
  cutAfter: boolean;
}

export function planBatchSequence(
  rows: readonly Record<string, string>[],
  opts: BatchSeparatorOptions,
): BatchPlanEntry[] {
  if (rows.length === 0) return [];
  const groups: { key: string; indices: number[] }[] = [];
  if (opts.triggerMode === "byField") {
    const field = opts.batchField || "批次";
    for (let i = 0; i < rows.length; i++) {
      const key = String(rows[i]?.[field] ?? "").trim() || "默认批次";
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.indices.push(i);
      else groups.push({ key, indices: [i] });
    }
  } else {
    const n = Math.max(1, Math.floor(opts.everyN ?? 50));
    for (let i = 0; i < rows.length; i += n) {
      const indices: number[] = [];
      for (let j = i; j < Math.min(rows.length, i + n); j++) indices.push(j);
      groups.push({ key: `第 ${groups.length + 1} 批`, indices });
    }
  }

  const out: BatchPlanEntry[] = [];
  groups.forEach((g, gi) => {
    const first = g.indices[0] ?? 0;
    const last = g.indices[g.indices.length - 1] ?? 0;
    const isLastGroup = gi === groups.length - 1;
    const cutAfter = Boolean(opts.cutBetween && !isLastGroup);
    const groupStart = out.length;
    if (opts.insertHeader) {
      out.push({
        kind: "header", rowIndex: first, batchIndex: gi, batchKey: g.key,
        textLines: [`批次封条 #${gi + 1}`, `批次：${g.key}`, `张数：${g.indices.length} 张`, `起始记录：第 ${first + 1} 条`],
        cutAfter: false,
      });
    }
    g.indices.forEach((ri) => {
      out.push({ kind: "record", rowIndex: ri, batchIndex: gi, batchKey: g.key, textLines: [], cutAfter: false });
    });
    if (opts.insertFooter) {
      out.push({
        kind: "footer", rowIndex: last, batchIndex: gi, batchKey: g.key,
        textLines: [`批次结束 #${gi + 1}`, `批次：${g.key}`, `截止记录：第 ${last + 1} 条`],
        cutAfter: false,
      });
    }
    if (opts.insertBetween && !isLastGroup) {
      const next = groups[gi + 1];
      out.push({
        kind: "separator", rowIndex: first, batchIndex: gi, batchKey: g.key,
        textLines: [opts.separatorTitle || "批次分隔标签", `当前批次完成：${g.key}`, `下一批：${next?.key ?? ""}`],
        cutAfter: false,
      });
    }
    // Exactly one cut per batch boundary, on its final emitted item. Headers,
    // records, footers and separators must never each request another cut.
    const finalEntry = out.length > groupStart ? out[out.length - 1] : undefined;
    if (cutAfter && finalEntry) finalEntry.cutAfter = true;
  });
  return out;
}

/** 生成一张真实可打印的分隔/封条 ZPL 标签（^A0 文本行自动排布）。 */
export function buildSeparatorZpl(label: Pick<LabelConfig, "widthMm" | "heightMm" | "dpmm">, lines: readonly string[]): string {
  const w = mmToDots(label.widthMm, label.dpmm);
  const h = mmToDots(label.heightMm, label.dpmm);
  const fH = Math.max(20, Math.round(h / (lines.length * 3 + 2)));
  const out = ["^XA", `^PW${w}`, `^LL${h}`];
  lines.slice(0, 6).forEach((line, idx) => {
    const y = Math.round((idx + 1) * (h / 7));
    out.push(`^FO${Math.round(w * 0.05)},${y}^A0N,${fH},${Math.round(fH * 0.85)}^FD${line.split("^").join(" ").split(String.fromCharCode(28)).join(" ")}^FS`);
  });
  out.push("^XZ");
  return out.join("\n");
}

/** #353 一键跳转到出错记录：定位数据集中不符合必填/长度/正则规则的行。 */
export interface DatasetErrorCheck {
  requiredFields?: string[];
  maxLengths?: Record<string, number>;
  patterns?: Record<string, string>;
}

export interface DatasetErrorRow {
  rowIndex: number;
  rowNumber: number;
  issues: string[];
}

export function findDatasetErrorRows(
  rows: readonly Record<string, string>[],
  check: DatasetErrorCheck,
): DatasetErrorRow[] {
  const result: DatasetErrorRow[] = [];
  rows.forEach((r, idx) => {
    const issues: string[] = [];
    for (const f of check.requiredFields ?? []) {
      if (!String(r[f] ?? "").trim()) issues.push(`字段「${f}」为空`);
    }
    for (const [f, maxLen] of Object.entries(check.maxLengths ?? {})) {
      const v = String(r[f] ?? "");
      if (v.length > maxLen) issues.push(`字段「${f}」长度 ${v.length} 超过上限 ${maxLen}`);
    }
    for (const [f, pat] of Object.entries(check.patterns ?? {})) {
      try {
        const re = new RegExp(pat);
        if (!re.test(String(r[f] ?? ""))) issues.push(`字段「${f}」格式不匹配 /${pat}/`);
      } catch {
        issues.push(`字段「${f}」正则无效`);
      }
    }
    if (issues.length > 0) result.push({ rowIndex: idx, rowNumber: idx + 1, issues });
  });
  return result;
}

/** #354 打印中心：把多个不同模板生成的 ZPL 指令合并为一个按队列顺序的打印包，并附带份数展开。 */
export interface PrintCenterItem {
  id: string;
  name: string;
  enabled: boolean;
  copies: number;
  zpl: string;
  printer?: string;
}

function repeatInsideZpl(zpl: string, copies: number): string {
  const n = Math.max(1, Math.floor(Number.isFinite(copies) ? copies : 1));
  if (n === 1) return zpl;
  // 对每个 ^XA...^XZ 块：先移除已有 ^PQ，再在 ^XZ 前写入唯一的 ^PQn，避免出现 ^PQ2^PQ3 这类重复份数指令。
  const applyBlock = (block: string) => block.replace(/\^PQ[^^\r\n]*/gi, "").replace(/\^XZ/i, `^PQ${n}\n^XZ`);
  if (!/\^XA[\s\S]*?\^XZ/i.test(zpl)) return `^XA\n${zpl}\n^PQ${n}\n^XZ`;
  return zpl.replace(/\^XA[\s\S]*?\^XZ/gi, applyBlock);
}

export function composePrintCenterZpl(items: readonly PrintCenterItem[]): string {
  const blocks: string[] = [];
  items.filter((i) => i.enabled && i.zpl.trim()).forEach((item, idx) => {
    blocks.push(`^FX [PrintCenter ${idx + 1}] ${item.name.replace(/\^/g, "")} -> ${item.printer ?? "默认"}\n${repeatInsideZpl(item.zpl, item.copies)}`);
  });
  return blocks.join("\n");
}

/** #355 Batch Maker（批次制作器）：把多个模板（含设计 JSON、绑定数据记录快照与打印参数）打包成单个自包含打印包。 */
export const BATCH_PACKAGE_MAGIC = "LWLabelBatchPackage";
export const BATCH_PACKAGE_VERSION = 1;

export interface BatchPackageEntry {
  id: string;
  name: string;
  designJson: string;
  records: Record<string, string>[];
  printer?: string;
  copies: number;
  notes?: string;
}

export interface BatchPackageFile {
  magic: typeof BATCH_PACKAGE_MAGIC;
  version: number;
  createdAt: string;
  packageName: string;
  entries: BatchPackageEntry[];
}

export function createBatchPackage(
  packageName: string,
  entries: readonly BatchPackageEntry[],
  now = new Date(),
): string {
  const file: BatchPackageFile = {
    magic: BATCH_PACKAGE_MAGIC,
    version: BATCH_PACKAGE_VERSION,
    createdAt: now.toISOString(),
    packageName,
    entries: entries.map((e) => ({ ...e, copies: Math.max(1, Math.floor(Number.isFinite(e.copies) ? e.copies : 1)) })),
  };
  return JSON.stringify(file, null, 2);
}

export type ParseBatchResult =
  | { ok: true; bundle: BatchPackageFile }
  | { ok: false; error: string };

export function parseBatchPackage(json: string): ParseBatchResult {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return { ok: false, error: "不是有效的 JSON 文件" }; }
  if (!raw || typeof raw !== "object") return { ok: false, error: "打印包格式不正确" };
  const obj = raw as Record<string, unknown>;
  if (obj.magic !== BATCH_PACKAGE_MAGIC) return { ok: false, error: "缺少 LWLabelBatchPackage 标识，非 LWLabel 打印包" };
  if (typeof obj.version !== "number" || obj.version > BATCH_PACKAGE_VERSION) return { ok: false, error: "打印包版本过新，当前软件不支持" };
  if (!Array.isArray(obj.entries) || obj.entries.length === 0) return { ok: false, error: "打印包内没有任何模板条目" };
  for (const e of obj.entries) {
    if (!e || typeof e !== "object") return { ok: false, error: "条目格式损坏" };
    const en = e as Record<string, unknown>;
    if (typeof en.designJson !== "string" || en.designJson.length === 0) return { ok: false, error: `条目 ${String(en.name ?? "")} 缺少模板 designJson` };
    try { JSON.parse(en.designJson); } catch { return { ok: false, error: `条目 ${String(en.name ?? "")} 的 designJson 无效` }; }
  }
  const entries: BatchPackageEntry[] = obj.entries.map((e, i) => {
    const en = e as Record<string, unknown>;
    return {
      id: typeof en.id === "string" ? en.id : `entry-${i}`,
      name: typeof en.name === "string" ? en.name : `标签 ${i + 1}`,
      designJson: String(en.designJson),
      records: Array.isArray(en.records)
        ? (en.records as unknown[]).filter((r): r is Record<string, string> => !!r && typeof r === "object" && !Array.isArray(r)).map((r) => ({ ...r }))
        : [],
      printer: typeof en.printer === "string" ? en.printer : undefined,
      copies: Math.max(1, Number.isFinite(Number(en.copies)) ? Math.floor(Number(en.copies)) : 1),
      notes: typeof en.notes === "string" ? en.notes : undefined,
    };
  });
  return {
    ok: true,
    bundle: {
      magic: BATCH_PACKAGE_MAGIC,
      version: obj.version,
      createdAt: typeof obj.createdAt === "string" ? obj.createdAt : new Date().toISOString(),
      packageName: typeof obj.packageName === "string" ? obj.packageName : "未命名打印包",
      entries,
    },
  };
}

/** #357 历史作业选择性重印：保持原序列号 / 递增流水号 / 加水印。 */
export interface ReprintSerialOptions {
  mode: "keep" | "increment" | "watermark";
  step?: number;
  watermarkText?: string;
}

export function incrementTrailingNumber(text: string, step: number): string {
  const m = text.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return text;
  const head = m[1] ?? "";
  const digits = m[2] ?? "0";
  const tail = m[3] ?? "";
  const stepN = Math.max(1, Number.isFinite(step) ? Math.floor(step) : 1);
  // Serial numbers longer than 15 digits exceed IEEE-754 integer precision.
  const next = digits.length > 15 ? (BigInt(digits) + BigInt(stepN)).toString() : String(Math.max(0, Number(digits) + stepN));
  const padded = next.padStart(digits.length, "0");
  return `${head}${padded}${tail}`;
}

/** 对 ZPL 文本中 ^FD...^FS 字段的数据尾部流水号按策略处理（保留原样、步进，或在标签顶部叠加可见的重印水印字段）。 */
export function applyReprintSerialToZpl(zpl: string, opts: ReprintSerialOptions): string {
  if (opts.mode === "keep") return zpl;
  if (opts.mode === "watermark") {
    const wmRaw = (opts.watermarkText ?? "重印").replace(/[\^~]/g, "").trim() || "重印";
    const wmField = `^FO12,12^A0N,28,28^FD${wmRaw}^FS`;
    const xa = zpl.search(/\^XA/i);
    if (xa >= 0) return `${zpl.slice(0, xa + 3)}\n${wmField}${zpl.slice(xa + 3)}`;
    return `${wmField}\n${zpl}`;
  }
  let firstField = true;
  return zpl.replace(/\^FD([\s\S]*?)\^FS/gi, (_all, body: string) => {
    if (!firstField) return _all;
    firstField = false;
    return `^FD${incrementTrailingNumber(body, opts.step ?? 1)}^FS`;
  });
}

/** #360 打印作业暂停/继续/取消（状态机 + 异步循环驱动 + 官方 ZPL ~PP / ~PS 命令常量）。 */
export const ZPL_PAUSE_PRINTER_CMD = "~PP";
export const ZPL_RESUME_PRINTER_CMD = "~PS";

export type QueueRunState = "idle" | "running" | "paused" | "cancelled" | "completed" | "aborted";

export class BatchQueueController {
  private stateValue: QueueRunState = "idle";
  private resumeWaiters: (() => void)[] = [];
  private listeners = new Set<() => void>();

  get state(): QueueRunState { return this.stateValue; }

  private setState(s: QueueRunState): void {
    this.stateValue = s;
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  start(): void {
    if (this.stateValue === "idle" || this.stateValue === "completed" || this.stateValue === "cancelled" || this.stateValue === "aborted") {
      this.setState("running");
    }
  }

  pause(): void {
    if (this.stateValue === "running") this.setState("paused");
  }

  resume(): void {
    if (this.stateValue === "paused") {
      this.setState("running");
      const ws = this.resumeWaiters.splice(0);
      ws.forEach((r) => r());
    }
  }

  cancel(): void {
    if (this.stateValue === "running" || this.stateValue === "paused") {
      this.setState("cancelled");
      const ws = this.resumeWaiters.splice(0);
      ws.forEach((r) => r());
    }
  }

  private releaseWaiters(): void {
    const ws = this.resumeWaiters.splice(0);
    ws.forEach((r) => r());
  }

  markAborted(): void { this.setState("aborted"); this.releaseWaiters(); }
  markCompleted(): void { if (this.stateValue !== "cancelled") { this.setState("completed"); this.releaseWaiters(); } }

  /** 在执行下一个批次动作前等待；若处于 paused 挂起直到 resume/cancel，返回 false 表示应停止执行。 */
  async beforeNextItem(): Promise<boolean> {
    if (this.stateValue === "cancelled" || this.stateValue === "aborted") return false;
    if (this.stateValue === "paused") {
      await new Promise<void>((resolve) => { this.resumeWaiters.push(resolve); });
    }
    return this.stateValue === "running";
  }
}

/** #364 打印失败处理策略与重试执行器。 */
export type FailurePolicy = "abort" | "skip" | "retryThenSkip" | "retryThenAbort";

export interface BatchExecutionItemReport {
  index: number;
  ok: boolean;
  attempts: number;
  error?: string;
}

export interface BatchExecutionSummary {
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  aborted: boolean;
  reports: BatchExecutionItemReport[];
}

export async function executeWithFailurePolicy(
  count: number,
  runOne: (index: number) => Promise<void>,
  policy: FailurePolicy,
  maxRetries = 2,
  controller?: BatchQueueController,
): Promise<BatchExecutionSummary> {
  const reports: BatchExecutionItemReport[] = [];
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;
  let aborted = false;
  const retriesAllowed = policy === "retryThenSkip" || policy === "retryThenAbort" ? Math.max(0, Math.floor(maxRetries)) : 0;

  for (let i = 0; i < count; i++) {
    if (controller) {
      const proceed = await controller.beforeNextItem();
      if (!proceed) { aborted = true; break; }
    }
    let attempts = 0;
    let lastErr = "";
    let done = false;
    for (let r = 0; r <= retriesAllowed; r++) {
      attempts++;
      try {
        await runOne(i);
        done = true;
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }
    if (done) { succeeded++; reports.push({ index: i, ok: true, attempts }); continue; }
    failed++;
    reports.push({ index: i, ok: false, attempts, error: lastErr });
    if (policy === "abort" || policy === "retryThenAbort") {
      aborted = true;
      controller?.markAborted();
      break;
    }
    skipped++;
  }
  if (!aborted) controller?.markCompleted();
  return { total: count, succeeded, failed, skipped, aborted, reports };
}

/** #363 打印完成后动作：纯数据配置 + 依赖注入执行器，支持错误隔离继续执行后续动作。 */
export type PostPrintAction =
  | { id: string; type: "beep"; times?: number }
  | { id: string; type: "webhook"; url: string; method?: "GET" | "POST" }
  | { id: string; type: "downloadResult"; filename: string }
  | { id: string; type: "runScript"; code: string }
  | { id: string; type: "closeDocument" }
  | { id: string; type: "copyText"; text: string };

export interface PostPrintContext {
  documentName: string;
  jobCount: number;
  payloadText?: string;
}

export interface PostPrintExecutor {
  beep: (times: number) => Promise<void> | void;
  webhook: (url: string, method: "GET" | "POST", body: string) => Promise<void> | void;
  downloadResult: (filename: string, content: string) => void;
  runScript: (code: string, context: PostPrintContext) => Promise<void> | void;
  closeDocument: () => void;
  copyText: (text: string) => Promise<void> | void;
}

export async function executePostPrintActions(
  actions: readonly PostPrintAction[],
  ctx: PostPrintContext,
  executor: PostPrintExecutor,
): Promise<{ okIds: string[]; failed: { id: string; error: string }[] }> {
  const okIds: string[] = [];
  const failed: { id: string; error: string }[] = [];
  for (const a of actions) {
    try {
      switch (a.type) {
        case "beep": await executor.beep(Math.max(1, a.times ?? 2)); break;
        case "webhook": {
          const u = a.url.trim();
          if (!/^https?:\/\//i.test(u)) throw new Error("Webhook 地址需以 http:// 或 https:// 开头");
          await executor.webhook(u, a.method ?? "POST", JSON.stringify({ document: ctx.documentName, count: ctx.jobCount, time: new Date().toISOString() }));
          break;
        }
        case "downloadResult": await executor.downloadResult(a.filename || `${ctx.documentName}-回执.txt`, ctx.payloadText ?? `打印完成 ${ctx.jobCount} 张`); break;
        case "runScript": await executor.runScript(a.code, ctx); break;
        case "closeDocument": executor.closeDocument(); break;
        case "copyText": await executor.copyText(a.text); break;
      }
      okIds.push(a.id);
    } catch (e) {
      failed.push({ id: a.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { okIds, failed };
}

/** 辅助：批次号转罗马展示格式（供封条模板调用）。 */
export function formatBatchOrdinal(n: number, mode: "number" | "roman" = "number"): string {
  return mode === "roman" ? toRoman(n) : String(n);
}
