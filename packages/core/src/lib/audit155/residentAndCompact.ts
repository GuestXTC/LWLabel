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
    driftMmPer100Mm: 100 * (physicalDotsPerMm / safeNominal - 1) / (physicalDotsPerMm / safeNominal),
    dotOffsetAtPositionMm: (posMm: number) => Math.round(posMm * physicalDotsPerMm - posMm * safeNominal),
  };
}

export interface CompactZplOptions {
  stripComments?: boolean;
  dedupeFont?: boolean;
  inlineFormat?: boolean;
}

/** #58 打印指令精简：状态机扫描，保护 ^FD...^FS 数据段内所有空格与换行不被改动。 */
export function compactZplDetailed(
  zpl: string,
  opts: CompactZplOptions = {},
): { output: string; originalBytes: number; compactBytes: number; savedBytes: number } {
  const stripComments = opts.stripComments ?? true;
  const dedupeFont = opts.dedupeFont ?? true;
  const inlineFormat = opts.inlineFormat ?? true;
  const originalBytes = new TextEncoder().encode(zpl).length;

  // Tokenize into commands starting at ^ or ~ outside ^FD...^FS blocks
  const tokens: string[] = [];
  let i = 0;
  let cur = "";
  const pushCur = () => { if (cur.trim()) tokens.push(cur.trim()); cur = ""; };
  while (i < zpl.length) {
    const ch = zpl.charAt(i);
    const next2 = zpl.slice(i, i + 2).toUpperCase();
    if (next2 === "^FD") {
      pushCur();
      // read until ^FS (inclusive)
      let end = zpl.indexOf("^FS", i + 3);
      if (end === -1) end = zpl.length; else end += 3;
      tokens.push(zpl.slice(i, end).replace(/\r?\n/g, ""));
      i = end;
      continue;
    }
    if ((ch === "^" || ch === "~") && cur.trim().length > 0) pushCur();
    if (ch === "\r" || ch === "\n") {
      if (cur.trim()) pushCur();
      cur = "";
      i++;
      continue;
    }
    cur += ch;
    i++;
  }
  pushCur();

  const kept: string[] = [];
  let lastFont = "";
  for (const tok of tokens) {
    const upper = tok.toUpperCase();
    if (stripComments && upper.startsWith("^FX")) continue;
    if (upper.startsWith("^XA")) { lastFont = ""; }
    if (dedupeFont && upper.startsWith("^CF")) {
      const normalized = tok.replace(/\s+/g, "");
      if (normalized === lastFont) continue;
      lastFont = normalized;
    }
    if (upper.startsWith("^FS")) {
      kept.push(upper);
      continue;
    }
    kept.push(tok);
  }

  // Collapse pure-whitespace tokens and merge lines when inlineFormat requested (separator "" between ^ commands is ZPL-safe)
  const cleaned = kept.map((t) => t.trim()).filter(Boolean);
  const output = inlineFormat ? cleaned.join("") : cleaned.join("\n");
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
