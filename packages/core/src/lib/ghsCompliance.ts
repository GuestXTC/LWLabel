export const GHS_PICTOGRAM_CODES = [
  "GHS01",
  "GHS02",
  "GHS03",
  "GHS04",
  "GHS05",
  "GHS06",
  "GHS07",
  "GHS08",
  "GHS09",
] as const;

export type GhsPictogramCode = (typeof GHS_PICTOGRAM_CODES)[number];

export interface GhsPictogramInfo {
  code: GhsPictogramCode;
  nameZh: string;
  nameEn: string;
  hazardZh: string;
  hazardEn: string;
  file: string;
}

export const GHS_PICTOGRAMS: readonly GhsPictogramInfo[] = [
  { code: "GHS01", nameZh: "爆炸的炸弹", nameEn: "Exploding bomb", hazardZh: "爆炸物", hazardEn: "Explosives", file: "ghs/GHS01.svg" },
  { code: "GHS02", nameZh: "火焰", nameEn: "Flame", hazardZh: "易燃物", hazardEn: "Flammables", file: "ghs/GHS02.svg" },
  { code: "GHS03", nameZh: "圆圈上的火焰", nameEn: "Flame over circle", hazardZh: "氧化性物质", hazardEn: "Oxidizers", file: "ghs/GHS03.svg" },
  { code: "GHS04", nameZh: "高压气瓶", nameEn: "Gas cylinder", hazardZh: "加压气体", hazardEn: "Gases under pressure", file: "ghs/GHS04.svg" },
  { code: "GHS05", nameZh: "腐蚀", nameEn: "Corrosion", hazardZh: "腐蚀性物质", hazardEn: "Corrosives", file: "ghs/GHS05.svg" },
  { code: "GHS06", nameZh: "骷髅与交叉骨", nameEn: "Skull and crossbones", hazardZh: "急性毒性", hazardEn: "Acute toxicity", file: "ghs/GHS06.svg" },
  { code: "GHS07", nameZh: "感叹号", nameEn: "Exclamation mark", hazardZh: "刺激/有害/麻醉", hazardEn: "Irritant / harmful", file: "ghs/GHS07.svg" },
  { code: "GHS08", nameZh: "健康危害", nameEn: "Health hazard", hazardZh: "严重健康危害", hazardEn: "Serious health hazard", file: "ghs/GHS08.svg" },
  { code: "GHS09", nameZh: "环境", nameEn: "Environment", hazardZh: "危害水生环境", hazardEn: "Hazardous to the aquatic environment", file: "ghs/GHS09.svg" },
];

export const GHS_PICTOGRAM_MAP: Record<GhsPictogramCode, GhsPictogramInfo> = Object.fromEntries(
  GHS_PICTOGRAMS.map((p) => [p.code, p]),
) as Record<GhsPictogramCode, GhsPictogramInfo>;

export type GhsSignalWord = "danger" | "warning" | "none";
export type GhsIssueSeverity = "error" | "warning" | "info";

export interface GhsIssue {
  code: string;
  severity: GhsIssueSeverity;
  field: string;
  message: string;
}

/** Raw label data. Codes accept arrays or a comma/semicolon separated string. */
export interface GhsLabelData {
  productName?: string;
  productCode?: string;
  signalWord?: string;
  hCodes?: string[] | string;
  pCodes?: string[] | string;
  pictograms?: string[] | string;
  supplier?: string;
  emergencyPhone?: string;
  netContent?: string;
  lotNo?: string;
  expiryDate?: string;
  smallPackage?: boolean;
  /** Snake-case aliases accepted from ERP/MES JSON and CSV columns. */
  product_name?: string;
  product_code?: string;
  signal_word?: string;
  h_codes?: string[] | string;
  p_codes?: string[] | string;
  emergency_phone?: string;
  net_content?: string;
  lot_no?: string;
  expiry_date?: string;
}

export interface GhsNormalized {
  signalWord: GhsSignalWord | null;
  hCodes: string[];
  pCodes: string[];
  pictograms: GhsPictogramCode[];
  smallPackage: boolean | null;
}

export interface GhsValidationResult {
  valid: boolean;
  issues: GhsIssue[];
  normalized: GhsNormalized;
  summary: string;
}

export const GHS_SAMPLE_DATA: Required<Pick<GhsLabelData, "productName" | "productCode" | "signalWord" | "hCodes" | "pCodes" | "pictograms" | "supplier" | "emergencyPhone" | "netContent" | "lotNo">> = {
  productName: "无水乙醇（分析纯）",
  productCode: "ET-001-500",
  signalWord: "危险",
  hCodes: ["H225", "H319", "H336"],
  pCodes: ["P210", "P233", "P280", "P305+P351+P338"],
  pictograms: ["GHS02", "GHS07"],
  supplier: "示例化工有限公司",
  emergencyPhone: "+86-512-0000-0000",
  netContent: "500 mL",
  lotNo: "LOT-2026-001",
};

const SIGNAL_WORDS: Record<string, GhsSignalWord> = {
  danger: "danger",
  "危险": "danger",
  "危険": "danger",
  warning: "warning",
  "警告": "warning",
  "注意": "warning",
  none: "none",
  "无": "none",
  "": "none",
};

const splitCodes = (value: string[] | string | undefined): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => splitCodes(item));
  }
  if (typeof value !== "string") return [];
  return value
    .replace(/\s*\+\s*/g, "+")
    .split(/[,;，；\s]+/)
    .map((part) => part.trim().toUpperCase())
    .filter((part) => part.length > 0);
};

const dedupe = (items: string[]): { unique: string[]; duplicates: string[] } => {
  const seen = new Set<string>();
  const unique: string[] = [];
  const duplicates: string[] = [];
  for (const item of items) {
    if (seen.has(item)) duplicates.push(item);
    else {
      seen.add(item);
      unique.push(item);
    }
  }
  return { unique, duplicates };
};

export const parseGhsCodeList = (value: string[] | string | undefined, prefix: "H" | "P"): string[] =>
  splitCodes(value).map((code) => code.replace(new RegExp(`^${prefix}\\s*`), prefix));

export const parseGhsPictograms = (value: string[] | string | undefined): { valid: GhsPictogramCode[]; unknown: string[] } => {
  const valid: GhsPictogramCode[] = [];
  const unknown: string[] = [];
  for (const raw of splitCodes(value)) {
    const match = /^GHS0?(\d)$/.exec(raw);
    const code = match ? (`GHS0${match[1]}` as GhsPictogramCode) : null;
    if (code && code in GHS_PICTOGRAM_MAP) {
      if (!valid.includes(code)) valid.push(code);
    } else {
      unknown.push(raw);
    }
  }
  return { valid, unknown };
};

/** Parses net content (mL / L) for the <=125 mL small-package relief check. */
export const parseVolumeMl = (netContent: string | undefined): number | null => {
  if (!netContent) return null;
  const match = /(\d+(?:\.\d+)?)\s*(ml|毫升|l|升)\b/i.exec(netContent.replace(/\u00a0/g, " "));
  if (!match) return null;
  const amount = Number.parseFloat(match[1] ?? "");
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "").toLowerCase();
  return unit === "l" || unit === "升" ? amount * 1000 : amount;
};

const H_CODE_PATTERN = /^H\d{3}(?:\+H\d{3})?$/;
const P_CODE_PATTERN = /^P\d{3}(?:\+P\d{3})*$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function validateGhsLabel(data: GhsLabelData, opts: { now?: Date } = {}): GhsValidationResult {
  const issues: GhsIssue[] = [];
  const add = (severity: GhsIssueSeverity, code: string, field: string, message: string) => {
    issues.push({ code, severity, field, message });
  };

  const field = {
    productName: data.productName ?? data.product_name ?? "",
    supplier: data.supplier ?? "",
    signalWord: data.signalWord ?? data.signal_word ?? "",
    hCodes: data.hCodes ?? data.h_codes,
    pCodes: data.pCodes ?? data.p_codes,
    emergencyPhone: data.emergencyPhone ?? data.emergency_phone ?? "",
    netContent: data.netContent ?? data.net_content,
    expiryDate: data.expiryDate ?? data.expiry_date ?? "",
  };

  const productName = field.productName.trim();
  if (!productName) add("error", "product-name-required", "productName", "产品名称/标识不能为空");
  const supplier = field.supplier.trim();
  if (!supplier) add("error", "supplier-required", "supplier", "供应商名称/识别信息不能为空");

  const rawSignal = field.signalWord.trim();
  const signalWord = SIGNAL_WORDS[rawSignal] ?? SIGNAL_WORDS[rawSignal.toLowerCase()] ?? null;
  if (signalWord === null) {
    add("error", "signal-word-unknown", "signalWord", `未知信号词「${rawSignal}」，应为 危险/Danger、警告/Warning 或 none/无`);
  }
  const hazardous = signalWord === "danger" || signalWord === "warning";

  const parsedH = parseGhsCodeList(field.hCodes, "H");
  const parsedP = parseGhsCodeList(field.pCodes, "P");
  const hCodes = dedupe(parsedH);
  const pCodes = dedupe(parsedP);
  for (const code of hCodes.unique) {
    if (!H_CODE_PATTERN.test(code)) add("error", "h-code-format", "hCodes", `危险性说明代码格式无效：${code}（示例：H225，组合示例 H300+H310）`);
  }
  for (const code of pCodes.unique) {
    if (!P_CODE_PATTERN.test(code)) add("error", "p-code-format", "pCodes", `防范说明代码格式无效：${code}（示例：P210 或 P305+P351+P338）`);
  }
  if (hCodes.duplicates.length > 0) add("warning", "h-code-duplicate", "hCodes", `重复的危险性说明：${hCodes.duplicates.join("、")}`);
  if (pCodes.duplicates.length > 0) add("warning", "p-code-duplicate", "pCodes", `重复的防范说明：${pCodes.duplicates.join("、")}`);

  const pictograms = parseGhsPictograms(data.pictograms);
  for (const raw of pictograms.unknown) {
    add("error", "pictogram-unknown", "pictograms", `未知 GHS 象形图代码：${raw}（有效代码 GHS01–GHS09）`);
  }
  if (pictograms.valid.length > 4) add("warning", "pictogram-many", "pictograms", "同一标签使用超过 4 个象形图，请核对分类与版式空间");

  if (hazardous) {
    if (hCodes.unique.length === 0) add("error", "h-codes-required", "hCodes", "危险/警告标签必须至少包含一条危险性说明（H 代码）");
    if (pCodes.unique.length === 0) add("error", "p-codes-required", "pCodes", "危险/警告标签必须至少包含一条防范说明（P 代码）");
    if (pictograms.valid.length === 0) add("warning", "pictograms-missing", "pictograms", "危险/警告标签未选择象形图，请确认该分类在适用法规下确实无需象形图");
    if (!field.emergencyPhone.trim()) add("warning", "emergency-phone-missing", "emergencyPhone", "未填写应急咨询电话；部分法规（如 OSHA HazCom、中国危化品标签）要求提供");
  } else if (signalWord === "none") {
    if (pictograms.valid.length > 0 || hCodes.unique.length > 0) {
      add("warning", "no-hazard-with-hazard-info", "signalWord", "信号词为「无」但填写了象形图或 H 代码，请确认分类是否缺失信号词");
    }
  }

  const expiryDate = field.expiryDate.trim();
  if (expiryDate) {
    const match = ISO_DATE_PATTERN.exec(expiryDate);
    let validDate = false;
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const dt = new Date(Date.UTC(year, month - 1, day));
      validDate = dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
    }
    if (!validDate) add("error", "expiry-date-invalid", "expiryDate", `有效期格式无效：${expiryDate}（应为 YYYY-MM-DD）`);
    else if (opts.now && expiryDate < opts.now.toISOString().slice(0, 10)) {
      add("warning", "expiry-date-past", "expiryDate", `有效期 ${expiryDate} 已早于当前日期`);
    }
  }

  const volumeMl = parseVolumeMl(field.netContent);
  const smallPackage = data.smallPackage ?? (volumeMl !== null ? volumeMl <= 125 : null);
  if (smallPackage === true) {
    add("info", "small-package-relief", "netContent", "净含量 ≤125 mL，可依据适用法规评估简化标签版式（小包装豁免/简化要求需企业质量部门确认）");
  }

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  return {
    valid: errors === 0,
    issues,
    normalized: {
      signalWord,
      hCodes: hCodes.unique,
      pCodes: pCodes.unique,
      pictograms: pictograms.valid,
      smallPackage,
    },
    summary:
      errors === 0
        ? `GHS 字段检查通过（${warnings} 条警告）`
        : `GHS 字段检查未通过：${errors} 个错误、${warnings} 个警告`,
  };
}