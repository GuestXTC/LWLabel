/** RFID 高级能力（#173/#174/#175/#179/#182/#185/#188）——指令与流程规划层，实际射频写标需 RFID 打印机硬件执行。 */

export interface PrinterRfidCapability {
  supportsRfid: boolean;
  rfidTabLabel: string;
  modelName: string;
  supportedBands: ("UHF" | "HF13.56M")[];
  standards: string[];
  supportsPermalock: boolean;
  supportsMultiBank: boolean;
  reason: string;
}

/** #174 按 RFID 打印机显示独立 RFID 选项卡：根据驱动/型号识别 RFID 能力。 */
export function resolvePrinterRfidCapability(printerModel: string): PrinterRfidCapability {
  const m = (printerModel ?? "").trim().toUpperCase();
  const hfKeywords = ["HF", "ICODE", "14443", "15693", "NXP"];
  const isHf = hfKeywords.some((k) => m.includes(k));
  const knownRfidModels = ["RIFD", "RFID", "ZT231R", "ZT411R", "ZT421R", "ZT610R", "ZT620R", "ZT510R", "RT411", "RT610", "CL4NXR", "CL4NX-R", "SATO RFID", "MH241T-R", "MH261T-R", "TSC-RFID", "QR-588R", "QR-888R", "TTP-244ME-R"];
  // 型号以 R 结尾或含 RFID/R 标识视为带 RFID 编码器（排除通用 R 误报需词边界）
  const hasRfidTag = m.includes("RFID") || knownRfidModels.some((k) => m.includes(k)) || /\b(ZT\d+|QR-\d+|CL4NX|MH\d+)[A-Z]*R\b/.test(m);
  const supportsRfid = hasRfidTag;
  const bands: ("UHF" | "HF13.56M")[] = supportsRfid ? (isHf ? ["HF13.56M"] : ["UHF"]) : [];
  return {
    supportsRfid,
    rfidTabLabel: supportsRfid ? (isHf ? "RFID 编码 (HF 13.56MHz)" : "RFID 编码 (UHF EPC)") : "RFID 编码",
    modelName: printerModel || "未指定打印机",
    supportedBands: bands,
    standards: supportsRfid ? (isHf ? ["ISO/IEC 14443-3A", "ISO/IEC 15693"] : ["EPC Gen2v2", "ISO/IEC 18000-63 (Type C)"]) : [],
    supportsPermalock: supportsRfid && !m.includes("PRINTER LITE"),
    supportsMultiBank: supportsRfid,
    reason: supportsRfid ? `识别到 ${printerModel} 内置 RFID 编码器，显示独立 RFID 选项卡` : `当前打印机“${printerModel || "未指定"}”未识别为 RFID 机型，RFID 专属写入选项默认收起/跳过`,
  };
}

/** #173 HF ISO 15693 / ISO 14443 内存块编码与校验。 */
export type HfStandard = "iso14443a" | "iso15693";
export interface HfBlockWrite {
  blockIndex: number;
  hexData: string;
}

export function planHfBlockWrites(
  standard: HfStandard,
  blocks: readonly HfBlockWrite[],
): { ok: boolean; blockSizeBytes: number; normalized: { blockIndex: number; hexData: string }[]; errors: string[]; vendorCommandLines: string[] } {
  const blockSizeBytes = standard === "iso15693" ? 4 : 4; // 多数 HF 指令按 4 字节块寻址（15693 亦支持 4 字节块写）
  const errors: string[] = [];
  const normalized: { blockIndex: number; hexData: string }[] = [];
  const sorted = [...blocks].sort((a, b) => a.blockIndex - b.blockIndex);
  const seen = new Set<number>();
  for (const b of sorted) {
    const cleanHex = b.hexData.replace(/\s+/g, "").toUpperCase();
    if (!Number.isInteger(b.blockIndex) || b.blockIndex < 0 || b.blockIndex > 256) {
      errors.push(`非法块地址：${b.blockIndex}`);
      continue;
    }
    if (seen.has(b.blockIndex)) { errors.push(`块地址重复：${b.blockIndex}`); continue; }
    seen.add(b.blockIndex);
    if (!/^[0-9A-F]*$/.test(cleanHex) || cleanHex.length !== blockSizeBytes * 2) {
      errors.push(`块 ${b.blockIndex} 需恰好 ${blockSizeBytes * 2} 位十六进制（${blockSizeBytes} 字节），当前 ${cleanHex.length / 2} 字节`);
      continue;
    }
    normalized.push({ blockIndex: b.blockIndex, hexData: cleanHex });
  }
  if (standard === "iso15693") {
    // ISO 15693 部分 UID 写入长度须符合页大小，这里给出标准 SGD / ^RF 兼容指令序列
  }
  const vendorCommandLines: string[] = normalized.map((b) => `^RFrH,${standard === "iso15693" ? "M" : "C"},${b.blockIndex},${b.hexData}`);
  return { ok: errors.length === 0, blockSizeBytes, normalized, errors, vendorCommandLines: errors.length === 0 ? vendorCommandLines : [] };
}

/** #175 RFID 多内存区同时读写（EPC / USER / TID / RESERVED）。 */
export interface RfidMemoryBankSpec {
  bank: "EPC" | "USER" | "TID" | "RESERVED";
  action: "read" | "write";
  dataHexOrAscii?: string;
  format?: "hex" | "ascii";
  startWord?: number;
  wordCount?: number;
  accessPasswordHex?: string;
  lockAfterWrite?: "none" | "userLock" | "permlock";
}

export function asciiToHex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function planMultiBankRfidTransaction(banks: readonly RfidMemoryBankSpec[]): {
  ok: boolean;
  steps: string[];
  commandSequence: string[];
  zplSummary: string[];
  errors: string[];
  warnings: string[];
} {
  const steps: string[] = [];
  const commandSequence: string[] = [];
  const zplSummary: string[] = ["^XA"];
  const errors: string[] = [];
  const warnings: string[] = [];

  // 推荐顺序：先读 TID（防错写），再写 USER / EPC，最后 Reserved 访问密码，最后锁区
  const order: Record<RfidMemoryBankSpec["bank"], number> = { TID: 0, USER: 1, EPC: 2, RESERVED: 3 };
  const sorted = [...banks].sort((a, b) => order[a.bank] - order[b.bank]);

  for (const b of sorted) {
    if (b.action === "write" && b.bank === "TID") {
      warnings.push("TID 区由芯片厂商出厂烧写，物理只读，已跳过 TID 写入请求");
      continue;
    }
    let hex = (b.dataHexOrAscii ?? "").replace(/\s+/g, "");
    if ((b.format ?? "hex") === "ascii") {
      hex = asciiToHex(b.dataHexOrAscii ?? "");
      if (hex.length % 4 !== 0) {
        hex += "00";
        warnings.push(`${b.bank} 区 ASCII 文本字节数为奇数，末尾自动补 1 字节 00 对齐 16-bit 字边界`);
      }
    }
    if (!/^[0-9A-Fa-f]*$/.test(hex) || hex.length % 4 !== 0) {
      errors.push(`${b.bank} 区数据需为 16 位字（word）整数倍十六进制（每 4 位 hex = 1 word = 16 bit）`);
      continue;
    }
    hex = hex.toUpperCase();
    if (b.bank === "RESERVED" && hex.length > 8 && b.action === "write") {
      errors.push("RESERVED 区一次写入指令长度异常（Kill/Access 密码各 32bit=8 hex，请分两次下发）");
      continue;
    }
    const startW = Math.max(0, Math.floor(b.startWord ?? 0));
    const words = Math.max(1, Math.ceil(hex.length / 4) || (b.wordCount ?? 1));
    steps.push(`${b.bank} 区 ${b.action === "write" ? "写入" : "读取"}：起始字地址 ${startW}，长度 ${words} word (${words * 16} bit)`);
    if (b.action === "write") {
      commandSequence.push(`RFID_WRITE_BANK:${b.bank}:START=${startW}:LEN=${words}:DATA=${hex}`);
      zplSummary.push(`^RFW,H,${b.bank === "EPC" ? "E" : b.bank === "USER" ? "U" : "R"},${b.bank === "USER" ? startW : startW},${words}W^FD${hex}^FS`);
    } else {
      commandSequence.push(`RFID_READ_BANK:${b.bank}:START=${startW}:LEN=${words}`);
      zplSummary.push(`^RFR,H,${b.bank === "EPC" ? "E" : b.bank === "USER" ? "U" : b.bank === "RESERVED" ? "R" : "T"},${startW},${words}W^FS`);
    }
    if (b.lockAfterWrite === "userLock") {
      commandSequence.push(`RFID_LOCK_BANK:${b.bank}:MODE=USER_LOCK`);
    } else if (b.lockAfterWrite === "permlock") {
      commandSequence.push(`RFID_LOCK_BANK:${b.bank}:MODE=PERMALOCK_PERMANENT`);
      warnings.push(`${b.bank} 区已勾选 Permalock 永久锁定（不可逆！后续无法重写）`);
    }
  }
  if (errors.length === 0) {
    if (banks.some((b) => b.bank === "EPC" && b.action === "write")) {
      const epcBank = banks.find((b) => b.bank === "EPC" && b.action === "write");
      const hexLen = epcBank ? asciiOrHexLen(epcBank) : 0;
      if (hexLen !== 24 && hexLen > 0) warnings.push(`EPC 载荷为 ${hexLen * 4} bit，非标准 96-bit (24 hex)，请确认 PC 长度字已同步设置`);
    }
    zplSummary.push("^RZ,100"); // 启用 RFID 校验/重试提示（示意兼容前缀）
  }
  zplSummary.push("^XZ");
  return { ok: errors.length === 0, steps, commandSequence, zplSummary: errors.length === 0 ? zplSummary : [], errors, warnings };
}

function asciiOrHexLen(b: RfidMemoryBankSpec): number {
  const h = b.format === "ascii" ? asciiToHex(b.dataHexOrAscii ?? "") : (b.dataHexOrAscii ?? "").replace(/\s+/g, "");
  return h.length;
}

/** #179 RFID 永久锁定（Permalock）：必须显式确认不可逆风险才允许生成锁定指令。 */
export interface PermalockPlanInput {
  enabled: boolean;
  targetBanks: ("EPC" | "USER")[];
  lockPasswordHex?: string;
  irreversibleConfirmed: boolean;
  doubleCheckTypedKeyword?: string;
}
export function planPermalockTransaction(input: PermalockPlanInput): {
  allowed: boolean;
  irreversible: boolean;
  commands: string[];
  warnings: string[];
  refusalReason?: string;
} {
  const warnings: string[] = ["永久锁定（Permalock）将熔断电熔丝位，锁定的内存区今后永远不能被重新写入或擦除！"];
  if (!input.enabled) return { allowed: false, irreversible: true, commands: [], warnings, refusalReason: "未启用永久锁定开关" };
  if (!input.irreversibleConfirmed) {
    return { allowed: false, irreversible: true, commands: [], warnings, refusalReason: "未勾选“我已了解不可逆风险”确认框，出于安全保护拒绝生成 Permalock 指令" };
  }
  if (input.doubleCheckTypedKeyword !== undefined && input.doubleCheckTypedKeyword !== "PERMALOCK") {
    return { allowed: false, irreversible: true, commands: [], warnings, refusalReason: "二次确认口令不正确，请输入大写 PERMALOCK" };
  }
  if (input.targetBanks.length === 0) {
    return { allowed: false, irreversible: true, commands: [], warnings, refusalReason: "未选择任何要锁定的内存区" };
  }
  const commands = input.targetBanks.map((b) => `RFID_PERMLOCK:${b}${input.lockPasswordHex ? `:PWD=${input.lockPasswordHex.toUpperCase()}` : ""}`);
  return { allowed: true, irreversible: true, commands, warnings };
}

/** #182 RFID TID 读回自动回填数据库：解析回传 TID，回填到记录并做芯片 TID 唯一性防重校验。 */
export function parseTidFromPrinterResponse(responseText: string): string[] {
  const out: string[] = [];
  const lines = responseText.split(/\r?\n/);
  for (const ln of lines) {
    const t = ln.trim();
    if (/^[0-9A-Fa-f]{16,32}$/.test(t)) out.push(t.toUpperCase());
    const m = /TID\s*[:=]\s*([0-9A-Fa-f]{8,32})/i.exec(t);
    if (m && m[1]) out.push(m[1].toUpperCase());
  }
  return Array.from(new Set(out));
}

export function mergeTidIntoRecords(
  records: readonly Record<string, string>[],
  tids: readonly string[],
  opts: { mode: "field" | "serialPrefix" | "fieldAndLog"; targetField?: string } = { mode: "field" },
): { rows: Record<string, string>[]; duplicateTids: string[]; unmatchedCount: number } {
  const targetField = opts.targetField ?? "TID";
  const seenCount = new Map<string, number>();
  tids.forEach((t) => seenCount.set(t.toUpperCase(), (seenCount.get(t.toUpperCase()) ?? 0) + 1));
  const duplicateTids = Array.from(seenCount.entries()).filter(([, c]) => c > 1).map(([t]) => t);
  let unmatchedCount = 0;
  const rows = records.map((r, idx) => {
    const tid = tids[idx]?.toUpperCase() ?? "";
    if (!tid) { unmatchedCount++; return { ...r }; }
    const next = { ...r };
    if (opts.mode === "serialPrefix") {
      const firstKey = Object.keys(r)[0] ?? "SN";
      next[firstKey] = `${tid}-${r[firstKey] ?? String(idx + 1)}`;
    }
    if (opts.mode !== "serialPrefix" || targetField !== "TID") next[targetField] = tid;
    if (opts.mode === "serialPrefix") next[targetField] = tid;
    return next;
  });
  return { rows, duplicateTids, unmatchedCount };
}

/** #185 RFID 写失败自动 VOID 与补标流程：状态机 + 补标重入队计划 + VOID 废标打印标签内容。 */
export interface RfidFailureFlowConfig {
  maxRetryPerLabel: number; // 芯片写失败在原地或新标签重试次数
  voidLabelText: string;    // 默认 VOID 字样
  autoPrintVoid: boolean;   // 失败标签物理打出 VOID 废标（由打印机在坏标上打印 VOID 提示）
  operatorConfirmRequired: boolean;
}
export type RfidWriteEvent =
  | { type: "startBatch"; totalLabels: number }
  | { type: "writeOk"; recordIndex: number }
  | { type: "writeFail"; recordIndex: number; reason: string }
  | { type: "voidPrinted" }
  | { type: "retryLabelResult"; ok: boolean }
  | { type: "reset" };

export interface RfidFailureFlowState {
  phase: "idle" | "encoding" | "voidingBadTag" | "reprintingCompensation" | "retryingOnNewLabel" | "awaitingOperator" | "completed" | "failed";
  targetTotal: number;
  goodWrittenCount: number;
  voidedTagCount: number;
  retryAttemptsOnCurrent: number;
  currentRecordIndex: number | null;
  history: string[];
  compensationQueueRecordIndices: number[];
}

export function createInitialRfidFailureState(): RfidFailureFlowState {
  return { phase: "idle", targetTotal: 0, goodWrittenCount: 0, voidedTagCount: 0, retryAttemptsOnCurrent: 0, currentRecordIndex: null, history: [], compensationQueueRecordIndices: [] };
}

export function reduceRfidFailureFlow(state: RfidFailureFlowState, event: RfidWriteEvent, cfg: RfidFailureFlowConfig): RfidFailureFlowState {
  switch (event.type) {
    case "reset":
      return createInitialRfidFailureState();
    case "startBatch":
      return { ...createInitialRfidFailureState(), phase: "encoding", targetTotal: Math.max(0, event.totalLabels), history: [`批次启动：目标良品 ${event.totalLabels} 枚 RFID 标签`] };
    case "writeOk": {
      const nextGood = state.goodWrittenCount + 1;
      return {
        ...state,
        phase: nextGood >= state.targetTotal && state.compensationQueueRecordIndices.length === 0 ? "completed" : "encoding",
        goodWrittenCount: nextGood,
        retryAttemptsOnCurrent: 0,
        currentRecordIndex: null,
        history: [...state.history, `记录 #${event.recordIndex + 1} RFID 写入成功（良品 ${nextGood}/${state.targetTotal}）`],
      };
    }
    case "writeFail": {
      const canRetryNow = state.retryAttemptsOnCurrent < cfg.maxRetryPerLabel;
      if (cfg.autoPrintVoid) {
        return {
          ...state,
          phase: "voidingBadTag",
          currentRecordIndex: event.recordIndex,
          history: [...state.history, `记录 #${event.recordIndex + 1} 写入失败（${event.reason}）→ 触发坏标自动印 VOID`],
        };
      }
      return {
        ...state,
        phase: canRetryNow ? "retryingOnNewLabel" : "awaitingOperator",
        currentRecordIndex: event.recordIndex,
        compensationQueueRecordIndices: state.compensationQueueRecordIndices.includes(event.recordIndex) ? state.compensationQueueRecordIndices : [...state.compensationQueueRecordIndices, event.recordIndex],
        history: [...state.history, `记录 #${event.recordIndex + 1} 失败（${event.reason}），${canRetryNow ? "直接换新标签重试" : "超过重试上限，加入补标队列等待人工确认"}`],
      };
    }
    case "voidPrinted": {
      const v = state.voidedTagCount + 1;
      const canRetry = state.retryAttemptsOnCurrent < cfg.maxRetryPerLabel;
      return {
        ...state,
        voidedTagCount: v,
        phase: canRetry ? "retryingOnNewLabel" : "reprintingCompensation",
        retryAttemptsOnCurrent: canRetry ? state.retryAttemptsOnCurrent + 1 : state.retryAttemptsOnCurrent,
        compensationQueueRecordIndices: state.currentRecordIndex !== null && !state.compensationQueueRecordIndices.includes(state.currentRecordIndex) && !canRetry ? [...state.compensationQueueRecordIndices, state.currentRecordIndex] : state.compensationQueueRecordIndices,
        history: [...state.history, `第 ${v} 张 VOID 废标已打印隔离${canRetry ? "，立即重试补打该记录" : "，已转入补标重打队列"}`],
      };
    }
    case "retryLabelResult":
      if (event.ok) {
        return reduceRfidFailureFlow({ ...state, compensationQueueRecordIndices: state.currentRecordIndex !== null ? state.compensationQueueRecordIndices.filter((i) => i !== state.currentRecordIndex) : state.compensationQueueRecordIndices }, { type: "writeOk", recordIndex: state.currentRecordIndex ?? 0 }, cfg);
      }
      return reduceRfidFailureFlow(state, { type: "writeFail", recordIndex: state.currentRecordIndex ?? 0, reason: "重试新标签再次写入失败" }, cfg);
  }
}

export function buildVoidLabelZpl(widthMm: number, heightMm: number, dpmm: number, text: string, reason: string): string {
  const w = Math.round(widthMm * dpmm), h = Math.round(heightMm * dpmm);
  const safeText = text.replace(/\^|~/g, " ");
  const safeReason = reason.replace(/\^|~/g, " ").slice(0, 40);
  return [
    "^XA", `^PW${w}`, `^LL${h}`, "^FO20,20", `^GB${w - 40},${h - 40},4,B^FS`,
    `^FO40,40^A0N,${Math.round(h * 0.2)},${Math.round(h * 0.2)}^FD${safeText}^FS`,
    `^FO30,${Math.round(h * 0.55)}^A0N,24,24^FD${safeReason}^FS`,
    "^XZ",
  ].join("\n");
}

/** #188 非 RFID 打印机跳过写入确认：非 RFID 机器默认静默跳过 RFID 写入与确认弹窗。 */
export function evaluateNonRfidSkipPolicy(
  printerCap: PrinterRfidCapability,
  policy: { skipOnNonRfid: boolean; promptWhenUnsupported: boolean },
): { executeRfidWrite: boolean; showConfirmPrompt: boolean; showWarningBanner: boolean; message: string } {
  if (!printerCap.supportsRfid) {
    if (policy.skipOnNonRfid && !policy.promptWhenUnsupported) {
      return { executeRfidWrite: false, showConfirmPrompt: false, showWarningBanner: false, message: `打印机 ${printerCap.modelName} 不支持 RFID，已按策略自动跳过 RFID 写入且不弹确认框，仅打印普通图形文字标签` };
    }
    return { executeRfidWrite: false, showConfirmPrompt: policy.promptWhenUnsupported, showWarningBanner: true, message: `目标打印机 ${printerCap.modelName} 非 RFID 机型，RFID 编码已跳过` };
  }
  return { executeRfidWrite: true, showConfirmPrompt: false, showWarningBanner: false, message: "RFID 打印机就绪，按当前 RFID 设置执行写入" };
}
