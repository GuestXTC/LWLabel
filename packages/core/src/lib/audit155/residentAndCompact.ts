import { recallWayIssue } from "../storedFormat";
import type { ResourceDelivery } from "../resourceDelivery";

/** #48 打印机语言自动识别（9100 端口多协议探测包与返回特征解析）。 */
export interface LanguageProbeResult {
  protocols: ("ZPL" | "TSPL" | "EPL" | "DPL" | "CPCL" | "SBPL")[];
  confidence: "high" | "medium" | "low";
  details: string[];
}

/** 向 9100 端口发送的探测包：ZPL ~HI 固件查询 + SGD 语言列表查询 + TSPL 控制码 ESC !? 状态查询。 */
export function buildLanguageProbePacket(): string {
  const esc = String.fromCharCode(27);
  return `~HI\r\n! U1 getvar "device.languages"\r\n${esc}!?`;
}

export function parseLanguageProbeResponse(raw: string): LanguageProbeResult {
  const text = raw ?? "";
  const protocols = new Set<LanguageProbeResult["protocols"][number]>();
  const details: string[] = [];

  if (/device\.languages|"ZPL"|ZPL\s*II|Zebra/i.test(text) || /\^XA/i.test(text)) {
    protocols.add("ZPL");
    details.push("响应包含 ZPL / Zebra Link-OS 固件或 device.languages 特征");
  }
  if (/"EPL"|EPL2|Easy Print/i.test(text)) { protocols.add("EPL"); details.push("响应包含 EPL 标识"); }
  if (/TSPL|TSC\s|AUTO\.BAS|\bTSC\b/i.test(text) || (text.trim().length >= 8 && /^[0-9A-F]{6,}$/i.test(text.trim()) && !/^\d+$/.test(text.trim()))) {
    protocols.add("TSPL");
    details.push("响应匹配 TSPL/十六进制状态回传特征");
  }
  if (/DPL|Datamax|Densitron/i.test(text)) { protocols.add("DPL"); details.push("响应包含 DPL 标识"); }
  if (/CPCL/i.test(text)) { protocols.add("CPCL"); details.push("响应包含 CPCL 标识"); }
  if (/SBPL|SATO/i.test(text)) { protocols.add("SBPL"); details.push("响应包含 SATO/SBPL 标识"); }

  const list = Array.from(protocols);
  const confidence: LanguageProbeResult["confidence"] = list.length > 0 ? "high" : "low";
  if (list.length === 0) details.push("未匹配已知语言签名，建议结合端口 9100 返回原文或手动指定指令集");
  return { protocols: list, confidence, details };
}

/** #52 串口握手与错误重试状态机（超时/奇偶校验/帧错误/溢出/流控阻塞）。 */
export type SerialHandshakeType = "none" | "rtscts" | "dtrdsr" | "xonxoff";
export type SerialErrorKind = "timeout" | "parityError" | "framingError" | "overrunError" | "flowControlTimeout" | "portClosed";

export interface SerialHandshakeSettings {
  handshake: SerialHandshakeType;
  baudRate: number;
  dataBits: 7 | 8;
  stopBits: 1 | 2;
  parity: "none" | "odd" | "even";
  flowControl: { rtscts: boolean; dtrdsr: boolean; xonxoff: boolean };
  maxRetries: number;
  timeoutMs: number;
}

export function serialHandshakeSettings(handshake: SerialHandshakeType, opts: Partial<SerialHandshakeSettings> = {}): SerialHandshakeSettings {
  return {
    handshake,
    baudRate: opts.baudRate ?? 9600,
    dataBits: opts.dataBits ?? 8,
    stopBits: opts.stopBits ?? 1,
    parity: opts.parity ?? "none",
    flowControl: {
      rtscts: handshake === "rtscts",
      dtrdsr: handshake === "dtrdsr",
      xonxoff: handshake === "xonxoff",
    },
    maxRetries: opts.maxRetries ?? 3,
    timeoutMs: opts.timeoutMs ?? 5000,
  };
}

export interface SerialRetryState {
  phase: "idle" | "writing" | "retrying" | "flowPaused" | "failed" | "done";
  attempts: number;
  maxRetries: number;
  backoffMs: number;
  lastError?: string;
}

export type SerialRetryAction =
  | { type: "startWrite" }
  | { type: "ackOk" }
  | { type: "error"; kind: SerialErrorKind }
  | { type: "reset" };

/** 纯 reducer：按错误类型决定重开串口（通讯故障）还是重发当前帧（超时），并指数退避；流控超时退避等待 RTS/CTS。 */
export function reduceSerialRetry(state: SerialRetryState, action: SerialRetryAction): SerialRetryState {
  switch (action.type) {
    case "startWrite":
      if (state.phase === "idle" || state.phase === "retrying") return { ...state, phase: "writing", attempts: state.attempts + 1 };
      return state;
    case "ackOk":
      return { ...state, phase: "done", backoffMs: 0, lastError: undefined };
    case "reset":
      return { ...state, phase: "idle", attempts: 0, backoffMs: 0, lastError: undefined };
    case "error": {
      const attempts = state.attempts;
      const canRetry = attempts < state.maxRetries;
      if (action.kind === "portClosed") {
        return { ...state, phase: "failed", lastError: "串口已断开，请检查 USB/串口线连接", backoffMs: 0 };
      }
      if (!canRetry) {
        return { ...state, phase: "failed", lastError: `串口通讯失败（已重试 ${attempts} 次）：${action.kind}`, backoffMs: 0 };
      }
      if (action.kind === "flowControlTimeout") {
        return { ...state, phase: "flowPaused", backoffMs: Math.min(5000, 500 * 2 ** Math.max(0, attempts - 1)), lastError: "RTS/CTS 流控超时，等待打印机缓冲可用" };
      }
      const backoff = action.kind === "parityError" || action.kind === "framingError"
        ? 800 // 波特率/校验不匹配类硬件噪声错误加重退避
        : 300 * 2 ** Math.max(0, attempts - 1);
      return { ...state, phase: "retrying", backoffMs: Math.min(5000, backoff), lastError: action.kind };
    }
  }
}

/** #57 打印头点阵对齐：标称分辨率（dots/mm）与实际物理 DPI 双值换算及累计偏差分析。 */
export interface PrintheadAlignmentInfo {
  nominalDpmm: number;
  dpi: number;
  physicalDotsPerMm: number;
  mmPerNominalDot: number;
  mmPerPhysicalDot: number;
  /** 用标称点距计算坐标在真实物理打印头上产生的累计误差（mm/100mm，正数表示偏长） */
  driftMmPer100Mm: number;
  /** 给定物理毫米位置在两种点距下对应的点坐标差（dots） */
  dotOffsetAtPositionMm: (posMm: number) => number;
}

export function printheadAlignmentInfo(nominalDpmm: number, dpi?: number): PrintheadAlignmentInfo {
  const safeNominal = nominalDpmm > 0 ? nominalDpmm : 8;
  const physicalDpi = dpi && dpi > 0 ? dpi : (safeNominal === 12 ? 300 : safeNominal === 24 ? 600 : Math.round(safeNominal * 25.4));
  const physicalDotsPerMm = physicalDpi / 25.4;
  return {
    nominalDpmm: safeNominal,
    dpi: physicalDpi,
    physicalDotsPerMm,
    mmPerNominalDot: 1 / safeNominal,
    mmPerPhysicalDot: 25.4 / physicalDpi,
    // 标称 8 dots/mm 驱动实际 203 dpi 打印头（7.992 dots/mm）：每个点略宽，100mm 坐标实际印出约 100.0985mm（偏长）。
    driftMmPer100Mm: 100 * (safeNominal / physicalDotsPerMm - 1),
    dotOffsetAtPositionMm: (posMm: number) => Math.round(posMm * physicalDotsPerMm - posMm * safeNominal),
  };
}

export interface CompactZplOptions {
  stripComments?: boolean;
  dedupeFont?: boolean;
  inlineFormat?: boolean;
}

/** #58 打印指令精简：状态机扫描；inlineFormat=true 合并指令间换行，false 保留命令行换行及 ^FD 内换行。 */
export function compactZplDetailed(
  zpl: string,
  opts: CompactZplOptions = {},
): { output: string; originalBytes: number; compactBytes: number; savedBytes: number } {
  const stripComments = opts.stripComments ?? true;
  const dedupeFont = opts.dedupeFont ?? true;
  const inlineFormat = opts.inlineFormat ?? true;
  const originalBytes = new TextEncoder().encode(zpl).length;
  const parts: string[] = [];
  let cur = "";
  let lineStandalone = false;
  const flush = () => {
    if (cur.trim()) parts.push(cur);
    cur = "";
    lineStandalone = false;
  };
  let lastFont = "";

  const appendToken = (tok: string) => {
    const trimmed = tok.trim();
    if (!trimmed) return;
    const upper = trimmed.toUpperCase();
    if (stripComments && upper.startsWith("^FX")) return;
    if (upper.startsWith("^XA")) lastFont = "";
    if (dedupeFont && upper.startsWith("^CF")) {
      const normalized = trimmed.replace(/\s+/g, "");
      if (normalized === lastFont) return;
      lastFont = normalized;
    }
    cur += trimmed;
  };

  let i = 0;
  const n = zpl.length;
  while (i < n) {
    const ch = zpl.charAt(i);
    if (ch === "\r") { i++; continue; }
    if (ch === "\n") {
      i++;
      if (lineStandalone || !inlineFormat) flush();
      continue;
    }
    // 物理行首为 SGD（!）指令：保持整行原样并保留换行，不与后续 ZPL 指令拼接（允许行首缩进空白）。
    if (i === 0 || zpl.charAt(i - 1) === "\n") {
      const sgdMatch = /^[ \t]*!/.exec(zpl.slice(i));
      if (sgdMatch) {
        flush();
        let end = i + sgdMatch[0].length;
        while (end < n && zpl.charAt(end) !== "\n" && zpl.charAt(end) !== "\r") end++;
        const line = zpl.slice(i, end).trimEnd();
        if (line) parts.push(line);
        i = end;
        if (i < n && zpl.charAt(i) === "\r") i++;
        if (i < n && zpl.charAt(i) === "\n") i++;
        continue;
      }
    }
    if (ch === " " || ch === "\t") { i++; continue; }
    if (ch !== "^" && ch !== "~") {
      // 未知前缀字符（非 ZPL 命令）：按原始文本保留到下一命令/换行。
      let j = i;
      while (j < n && zpl.charAt(j) !== "^" && zpl.charAt(j) !== "~" && zpl.charAt(j) !== "\n" && zpl.charAt(j) !== "\r") j++;
      const raw = zpl.slice(i, j).trim();
      if (raw) cur += raw;
      i = j;
      continue;
    }
    if (ch === "^" && zpl.slice(i, i + 3).toUpperCase() === "^FD") {
      // ^FD...^FS 数据段保护空格与大小写；inlineFormat=true 时按内联模式去除换行，false 时保留数据换行。
      const fsMatch = /\^FS/ig;
      fsMatch.lastIndex = i + 3;
      const m = fsMatch.exec(zpl);
      const end = m ? m.index + 3 : n;
      const fieldSegment = zpl.slice(i, end);
      const normalizedSegment = fieldSegment.replace(/\r\n/g, "\n");
      appendToken(inlineFormat ? normalizedSegment.replace(/\n/g, "") : normalizedSegment);
      if (!inlineFormat && fieldSegment.includes("\n")) lineStandalone = true;
      i = end;
      continue;
    }
    if (ch === "^" && zpl.slice(i, i + 3).toUpperCase() === "^FX" && stripComments) {
      // 注释从 ^FX 到下一个 ^/~ 或行尾；不吞掉同行的后续命令。
      i += 3;
      while (i < n && zpl.charAt(i) !== "^" && zpl.charAt(i) !== "~" && zpl.charAt(i) !== "\n" && zpl.charAt(i) !== "\r") i++;
      continue;
    }
    if (ch === "~") lineStandalone = true;
    const start = i;
    i++;
    while (i < n && zpl.charAt(i) !== "^" && zpl.charAt(i) !== "~" && zpl.charAt(i) !== "\n" && zpl.charAt(i) !== "\r") i++;
    appendToken(zpl.slice(start, i).trimEnd());
  }
  flush();

  // 纯 ^ 指令行合并为单段内联输出；SGD（!）与 ~ 控制行各自成段并用换行隔离，避免把整行设置粘到 ^XA 上。
  const output = parts.join("\n");
  const compactBytes = new TextEncoder().encode(output).length;
  return { output, originalBytes, compactBytes, savedBytes: Math.max(0, originalBytes - compactBytes) };
}

export function compactZplString(zpl: string, opts?: CompactZplOptions): string {
  return compactZplDetailed(zpl, opts).output;
}

/** #45 SmartPrint 智能模板打印决策 + #46 打印机代码模板字段（^XF 驻留格式召回 + ^FN 字段填充）。 */
export interface StoredFormatField {
  fnNumber: number;
  value: string;
}

export interface SmartPrintDecision {
  mode: "recall" | "fullJob";
  issues: ("longName" | "contested")[];
  reason: string;
}

export function planSmartPrintDelivery(
  page: { storedFormatPath?: string; storedFormatDelivery?: ResourceDelivery },
  allPages: readonly { storedFormatPath?: string }[],
  forceFullJob = false,
): SmartPrintDecision {
  if (forceFullJob || !page.storedFormatPath) {
    return { mode: "fullJob", issues: [], reason: forceFullJob ? "手动选择每次发送完整模板" : "未配置打印机驻留路径" };
  }
  const issue = recallWayIssue(page, allPages);
  if (issue === "longName") {
    return { mode: "fullJob", issues: [issue], reason: "驻留格式名超过 ^XF 支持的 8.3/格式长度限制，自动回退发送完整模板" };
  }
  if (issue === "contested") {
    return { mode: "fullJob", issues: [issue], reason: "多个页面共用同一打印机驻留名称（会互相覆盖），自动回退发送完整模板" };
  }
  return { mode: "recall", issues: [], reason: "命中可召回驻留格式（SmartPrint 只下发 ^XF 召回与 ^FN 变量字段）" };
}

export function buildStoredFormatRecallZpl(
  formatPath: string,
  fields: readonly StoredFormatField[],
): string {
  const safePath = formatPath.replace(/\^|~/g, "").replace(/^\^XF/i, "");
  const lines = ["^XA", `^XF${safePath}`];
  for (const f of fields) {
    if (f.fnNumber < 1 || f.fnNumber > 9999) continue;
    const cleanVal = f.value.replace(/\^/g, " ").replace(/~/g, " ");
    lines.push(`^FN${Math.floor(f.fnNumber)}^FD${cleanVal}^FS`);
  }
  lines.push("^XZ");
  return lines.join("\n");
}
