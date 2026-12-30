/**
 * Shared advanced barcode parameters and pure analysis/migration helpers for
 * the BarTender-aligned domain 5/6 items (#85–#150). Every prop is optional and
 * defaults to off/unset so existing designs emit byte-identical ZPL and render
 * identically on the canvas.
 */
import bwipjs from "bwip-js/browser";
import type { PropSpecs } from "../types/propSpec";
import { qrRequiredDataBits, qrVersionCapacityBits } from "./qrCustomEncoder";

export type CheckDigitMode = "both" | "encodeOnly" | "displayOnly" | "off";

export interface BarcodeAdvancedProps {
  /** Wide-to-narrow element ratio (2.0–3.0) for narrow/wide barcodes. */
  wideRatio?: number;
  /** Explicit quiet-zone padding in dots on each side (canvas + ^GFA agree). */
  quietZoneLeft?: number;
  quietZoneRight?: number;
  quietZoneTop?: number;
  quietZoneBottom?: number;
  /** 2D quiet zone in symbol modules on all four sides (rendered into raster). */
  quietZoneModules?: number;
  /** Draw `<` `>` quiet-zone limit marks outside the symbol (#95). */
  quietZoneIndicator?: boolean;
  /** Paint an explicit white backing box under symbol + quiet zone (#146). */
  quietZoneWhiteFill?: boolean;
  /** Bearer bar rectangular frame thickness in dots (ITF-14 #100). */
  bearerBarWidth?: number;
  /** Foreground bar/ink colour `#rrggbb` (#106 / #140). */
  barcodeInkColor?: string;
  /** Background colour `#rrggbb` (#140); defaults to white. */
  barcodeBgColor?: string;
  /** Check digit encoding vs human-readable display policy (#96). */
  checkDigitMode?: CheckDigitMode;
  /** Pharmacode target bar count 2–16 directly (#116). */
  pharmacodeBarCount?: number;
  /** DotCode mask 0–3 (#120 / #149). */
  dotcodeMask?: number;
  /** DotCode aspect ratio multiplier `ratio` (#120). */
  dotcodeRatio?: number;
  /** DotCode module pitch in dots (dot size control). */
  dotSizeDots?: number;
  /** Micro QR forced version M1–M4 (#124). */
  microQrVersion?: string;
  /** MicroPDF417 forced version formatted as `RxC`, e.g. `8x2` (#135). */
  microPdfVersion?: string;
  /** Macro PDF417 File ID (#135). */
  macroFileId?: string;
  /** PDF417 Macro structured append (#128). */
  macroSaEnabled?: boolean;
  macroSaIndex?: number;
  macroSaTotal?: number;
  /** QR symbol version lock 1–40 (#122). */
  qrVersion?: number;
  /** QR forced encoding mode (#125). */
  qrEncodingMode?: "auto" | "numeric" | "alphanumeric" | "byte" | "kanji";
  /** Explicit ECI designator (UTF-8 = 26, Shift-JIS = 20, Latin-1 = 3) (#142/#143). */
  eciNumber?: number;
  /** QR FNC1 in first / second position (#144). */
  qrFnc1First?: boolean;
  qrFnc1Second?: boolean;
  /** QR structured append (#128). */
  qrSaEnabled?: boolean;
  qrSaIndex?: number;
  qrSaTotal?: number;
  qrSaParity?: number;
  /** In-symbol QR logo box percentage (5–30) and monochrome bitmap rows (#141). */
  qrLogoSizePercent?: number;
  qrLogoBitmap?: string;
  /** GS1 DataBar composite linkage flag (#105). */
  databarLinkage?: boolean;
  /** PDF417 target width/height aspect ratio (#133). */
  pdfAspectTarget?: number;
  /** HRI firmware font designator `0` or `A`–`H` (#83). */
  hriFontId?: string;
  /** Explicit HRI font width in dots (0 = auto from height). */
  hriFontWidth?: number;
  /** HRI horizontal alignment under/over the bars (#93). */
  hriAlign?: "left" | "center" | "right";
  /** Aztec layer lock 1–32 or reader-init symbol flag (#137). */
  aztecLayers?: number;
  aztecReaderInit?: boolean;
  /** #86 Code 128 forced subset A/B/C (auto = automatic). */
  code128Subset?: "auto" | "A" | "B" | "C";
  /** #87 Explicit leading FNC character ("1" | "2" | "3") inserted into Code 128. */
  fncInsertCode?: string;
  /** #99 EAN/UPC add-on digits (2 or 5) rendered with configurable separation gap. */
  eanAddonDigits?: string;
  eanAddonGapDots?: number;
  /** #105 Stacked DataBar clean separator band height in dots & guard quiet band. */
  databarSeparatorHeight?: number;
  databarGuardMarginDots?: number;
  /** #110 Immediate keyboard charset-mask filtering in property panel input. */
  inputMaskFilter?: boolean;
  /** GS1 Composite symbol rendered as composite raster onto canvas / ^GFA (#164). */
  gs1Composite?: boolean;
  gs1CompositeProfile?: string;
  ccText?: string;
}

const num = (min: number, max: number, scale: "never" | "dots" = "never", integer = false) => ({
  type: "number" as const,
  min,
  max,
  scale,
  ...(integer ? { integer: true as const } : {}),
});

export const ADVANCED_BARCODE_PROP_SPECS: PropSpecs<BarcodeAdvancedProps> = {
  wideRatio: num(2, 3, "never"),
  quietZoneLeft: num(0, 200, "dots"),
  quietZoneRight: num(0, 200, "dots"),
  quietZoneTop: num(0, 200, "dots"),
  quietZoneBottom: num(0, 200, "dots"),
  quietZoneModules: num(0, 40, "never", true),
  quietZoneIndicator: { type: "boolean" },
  quietZoneWhiteFill: { type: "boolean" },
  bearerBarWidth: num(0, 100, "dots"),
  barcodeInkColor: { type: "string" },
  barcodeBgColor: { type: "string" },
  checkDigitMode: { type: "string", values: ["both", "encodeOnly", "displayOnly", "off"] },
  pharmacodeBarCount: num(2, 16, "never", true),
  dotcodeMask: num(0, 3, "never", true),
  dotcodeRatio: num(0.5, 5, "never"),
  dotSizeDots: num(1, 40, "dots"),
  microQrVersion: { type: "string", values: ["M1", "M2", "M3", "M4"] },
  microPdfVersion: { type: "string" },
  macroFileId: { type: "string" },
  macroSaEnabled: { type: "boolean" },
  macroSaIndex: num(0, 15, "never", true),
  macroSaTotal: num(1, 16, "never", true),
  qrVersion: num(1, 40, "never", true),
  qrEncodingMode: { type: "string", values: ["auto", "numeric", "alphanumeric", "byte", "kanji"] },
  eciNumber: num(0, 127, "never", true),
  qrFnc1First: { type: "boolean" },
  qrFnc1Second: { type: "boolean" },
  qrSaEnabled: { type: "boolean" },
  qrSaIndex: num(0, 15, "never", true),
  qrSaTotal: num(1, 16, "never", true),
  qrSaParity: num(0, 255, "never", true),
  qrLogoSizePercent: num(5, 30, "never"),
  qrLogoBitmap: { type: "string" },
  databarLinkage: { type: "boolean" },
  pdfAspectTarget: num(1.2, 12, "never"),
  hriFontId: { type: "string", values: ["0", "A", "B", "C", "D", "E", "F", "G", "H"] },
  hriFontWidth: num(1, 160, "dots", true),
  hriAlign: { type: "string", values: ["left", "center", "right"] },
  aztecLayers: num(0, 32, "never", true),
  aztecReaderInit: { type: "boolean" },
  code128Subset: { type: "string", values: ["auto", "A", "B", "C"] },
  fncInsertCode: { type: "string", values: ["1", "2", "3"] },
  eanAddonDigits: { type: "string" },
  eanAddonGapDots: num(0, 200, "dots"),
  databarSeparatorHeight: num(0, 40, "dots"),
  databarGuardMarginDots: num(0, 80, "dots"),
  inputMaskFilter: { type: "boolean" },
  gs1Composite: { type: "boolean" },
  gs1CompositeProfile: { type: "string" },
  ccText: { type: "string" },
};

export const ADVANCED_QUIET_ZONE_DEFAULT_MODULES: Record<string, number> = {
  qrcode: 4,
  microqrcode: 2,
  datamatrix: 1,
  pdf417: 2,
  micropdf417: 1,
  azteccode: 1,
  dotcode: 1,
  hanxin: 2,
};

/** Symbologies whose native ZPL command stays best unless custom options require raster. */
export function hasCustomQrOptions(p: BarcodeAdvancedProps): boolean {
  return (
    (p.qrVersion !== undefined && p.qrVersion > 0) ||
    (p.qrEncodingMode !== undefined && p.qrEncodingMode !== "auto") ||
    p.eciNumber !== undefined ||
    p.qrFnc1First === true ||
    p.qrFnc1Second === true ||
    p.qrSaEnabled === true ||
    (p.qrLogoSizePercent !== undefined && p.qrLogoSizePercent > 0) ||
    Boolean(p.qrLogoBitmap && p.qrLogoBitmap.length > 0)
  );
}

/** True when the symbol should be produced by the pure TS raster pipeline. */
export function barcodeNeedsAdvancedRaster(type: string, p: BarcodeAdvancedProps): boolean {
  if (type === "maxicode") return false;
  if (p.gs1Composite === true) return true;
  if (type === "code128" && ((p.code128Subset && p.code128Subset !== "auto") || p.fncInsertCode)) return true;
  if ((type === "ean13" || type === "ean8" || type === "upca") && (p.eanAddonDigits ?? "").replace(/\D/g, "").length >= 2) return true;
  if (type === "gs1databar" && ((p.databarSeparatorHeight ?? 0) > 0 || (p.databarGuardMarginDots ?? 0) > 0)) return true;
  if (type === "aztec" && (p.aztecLayers !== undefined || p.aztecReaderInit === true || Number((p as Record<string, unknown>).ecLevel) === 300)) return true;
  if (type === "pdf417" && p.pdfAspectTarget !== undefined) return true;
  if (p.barcodeInkColor && p.barcodeInkColor.toLowerCase() !== "#000000") return true;
  if (p.barcodeBgColor && p.barcodeBgColor.toLowerCase() !== "#ffffff") return true;
  if ((p.quietZoneLeft ?? 0) > 0 || (p.quietZoneRight ?? 0) > 0 || (p.quietZoneTop ?? 0) > 0 || (p.quietZoneBottom ?? 0) > 0) return true;
  if ((p.quietZoneModules ?? 0) > 0) return true;
  if (p.quietZoneIndicator || (p.bearerBarWidth ?? 0) > 0) return true;
  if (p.checkDigitMode && p.checkDigitMode !== "both") return true;
  if ((p.wideRatio ?? 0) > 0 && type !== "tlc39") return true;
  if (p.databarLinkage === true) return true;
  if (type === "qrcode" && hasCustomQrOptions(p)) return true;
  if (type === "pdf417" && (p.macroSaEnabled || (p.macroFileId && p.macroFileId.trim().length > 0))) return true;
  if (type === "micropdf417" && p.microPdfVersion) return true;
  if (type === "dotcode" && (p.dotcodeMask !== undefined || p.dotcodeRatio !== undefined || (p.dotSizeDots ?? 0) > 0)) return true;
  if (type === "microqrcode" && p.microQrVersion) return true;
  return false;
}

/** Normalises DataBar content to the verified BWIPP `(01)…` element-string form. */
export function toDataBarBwipText(content: string): string {
  const t = (content ?? "").trim();
  if (t.startsWith("(01)")) return t;
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 12 && digits.length <= 14) return `(01)${digits}`;
  return t;
}

/** ITF-14 check digit for a 13-digit prefix (GS1 mod-10 weights 3/1 from right). */
export function gs1CheckDigit(prefixDigits: string): string {
  const d = prefixDigits.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    const n = Number(d[d.length - 1 - i]);
    sum += n * (i % 2 === 0 ? 3 : 1);
  }
  return String((10 - (sum % 10)) % 10);
}

export interface Itf14Assessment {
  digits: string;
  normalized14: string | null;
  valid: boolean;
  problems: string[];
}

export function assessItf14(content: string): Itf14Assessment {
  const digits = (content ?? "").replace(/\D/g, "");
  const problems: string[] = [];
  if ((content ?? "").replace(/\D/g, "").length !== content.trim().length) {
    // Separators are stripped automatically on normalise; note it only if non-digit chars exist.
  }
  const normalized14 = digits.length >= 12 && digits.length <= 14
    ? digits.slice(0, 13).padStart(13, "0") + gs1CheckDigit(digits.slice(0, 13).padStart(13, "0"))
    : null;
  if (digits.length !== 14) problems.push(`当前为 ${digits.length} 位数字，ITF-14 需 14 位（含校验位）`);
  if (normalized14 && digits.length === 14 && normalized14 !== digits) {
    problems.push(`校验位应为 ${normalized14.slice(-1)}（当前 ${digits.slice(-1)}）`);
  }
  return { digits, normalized14, valid: problems.length === 0, problems };
}

/** One-click ITF-14 compliance patch (GS1 X dimension 0.495mm, ratio 2.5:1, bearer bars, 10X quiet zone). */
export function itf14CompliancePatch(dpmm: number): {
  moduleWidth: number;
  height: number;
  wideRatio: number;
  checkDigit: boolean;
  bearerBarWidth: number;
  quietZoneLeft: number;
  quietZoneRight: number;
  quietZoneTop: number;
  quietZoneBottom: number;
} {
  const dpmmSafe = dpmm > 0 ? dpmm : 8;
  const moduleWidth = Math.max(2, Math.round(0.495 * dpmmSafe));
  const bearer = Math.max(4, Math.round(moduleWidth * 2.5));
  const qzDots = moduleWidth * 10;
  return {
    moduleWidth,
    height: Math.max(80, Math.round(32 * dpmmSafe)),
    wideRatio: 2.5,
    checkDigit: true,
    bearerBarWidth: bearer,
    quietZoneLeft: qzDots,
    quietZoneRight: qzDots,
    quietZoneTop: Math.max(bearer * 2, Math.round(2 * moduleWidth)),
    quietZoneBottom: Math.max(bearer * 2, Math.round(2 * moduleWidth)),
  };
}

/** Resolve check-digit encoding + HRI visibility flags from explicit mode. */
export function resolveCheckDigitFlags(mode: CheckDigitMode | undefined, defaultEncode: boolean): {
  includeCheck: boolean;
  hriShowCheckDigit: boolean;
} {
  switch (mode) {
    case "encodeOnly":
      return { includeCheck: true, hriShowCheckDigit: false };
    case "displayOnly":
      return { includeCheck: false, hriShowCheckDigit: true };
    case "off":
      return { includeCheck: false, hriShowCheckDigit: false };
    case "both":
      return { includeCheck: true, hriShowCheckDigit: true };
    default:
      return { includeCheck: defaultEncode, hriShowCheckDigit: true };
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? "").trim());
  if (!m) return null;
  const n = parseInt(m[1] ?? "", 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function relLum(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function wcagLum(rgb: { r: number; g: number; b: number }): number {
  return 0.2126 * relLum(rgb.r) + 0.7152 * relLum(rgb.g) + 0.0722 * relLum(rgb.b);
}

export interface BarcodeContrastAssessment {
  wcagRatio: number;
  /** Contrast under 660nm red scanner illumination (red ink reflects red light). */
  redLaserContrastRatio: number;
  level: "good" | "warn" | "bad";
  redLaserRisk: boolean;
  message: string;
}

export function assessBarcodeContrast(inkHex = "#000000", bgHex = "#ffffff"): BarcodeContrastAssessment {
  const ink = hexToRgb(inkHex) ?? { r: 0, g: 0, b: 0 };
  const bg = hexToRgb(bgHex) ?? { r: 255, g: 255, b: 255 };
  const l1 = wcagLum(ink);
  const l2 = wcagLum(bg);
  const wcagRatio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  // Under red illumination, surface reflectance is dominated by red channel.
  const redInkLum = 0.2126 * relLum(ink.r) + 0.05;
  const redBgLum = 0.2126 * relLum(bg.r) + 0.05;
  const redRatio = Math.max(redInkLum, redBgLum) / Math.min(redInkLum, redBgLum);
  const redLaserRisk = ink.r > 150 && ink.g < 120 && (redRatio < 2.2 || redRatio < wcagRatio * 0.5);
  const level: BarcodeContrastAssessment["level"] = wcagRatio < 3 || redRatio < 1.8 ? "bad" : wcagRatio < 4.5 || redRatio < 3 ? "warn" : "good";
  const messages: string[] = [];
  if (wcagRatio < 4.5) messages.push(`视觉对比度 ${wcagRatio.toFixed(1)}:1 偏低（建议 ≥ 4.5:1，最低 3:1）`);
  if (redLaserRisk || redRatio < 2.5) messages.push(`红光扫描风险：红光下对比仅 ${redRatio.toFixed(2)}:1，红色油墨在红激光下接近白色会漏读`);
  return { wcagRatio, redLaserContrastRatio: redRatio, level, redLaserRisk, message: messages.join("；") || `对比度良好（视觉 ${wcagRatio.toFixed(1)}:1，红光 ${redRatio.toFixed(1)}:1）` };
}

/** Max recommended QR logo width % per EC level (ISO rule of thumb vs EC recovery). */
export function qrLogoMaxPercent(ecLevel: string): number {
  switch (ecLevel) {
    case "L":
      return 10;
    case "M":
      return 18;
    case "Q":
      return 25;
    case "H":
      return 32;
    default:
      return 18;
  }
}

export function qrLogoAdvice(ecLevel: string, sizePercent: number): { safe: boolean; maxPercent: number; message: string } {
  const maxPercent = qrLogoMaxPercent(ecLevel);
  const safe = sizePercent <= maxPercent && sizePercent > 0;
  return {
    safe,
    maxPercent,
    message: safe
      ? `当前纠错 ${ecLevel} 级可承受约 ${maxPercent}% 宽占比 Logo，当前 ${sizePercent}% 安全`
      : `Logo 宽占比 ${sizePercent}% 超过 ${ecLevel} 级建议上限 ${maxPercent}%，建议提升纠错等级或缩小 Logo`,
  };
}

/** Serialise/deserialize a compact monochrome bitmap grid (`1`/`0` rows separated by `/`). */
export function parseQrLogoBitmap(encoded: string | undefined): boolean[][] | null {
  if (!encoded) return null;
  const rows = encoded.split("/").filter((r) => r.length > 0);
  if (!rows.length || rows.some((r) => !/^[01]+$/.test(r) || r.length !== (rows[0]?.length ?? -1))) return null;
  return rows.map((r) => [...r].map((c) => c === "1"));
}

export function serializeQrLogoBitmap(grid: boolean[][]): string {
  return grid.map((row) => row.map((b) => (b ? "1" : "0")).join("")).join("/");
}

/** Applies the logo square centred into a QR module matrix (in-place on copy). */
export function overlayQrLogo(modules: boolean[][], logo: boolean[][] | null, sizePercent: number): boolean[][] {
  if (!logo || !logo.length) return modules;
  const n = modules.length;
  const boxModules = Math.max(1, Math.round((n * sizePercent) / 100));
  const out = modules.map((r) => [...r]);
  const startX = Math.floor((n - boxModules) / 2);
  const startY = Math.floor((n - boxModules) / 2);
  const lh = logo.length;
  const lw = logo[0]?.length ?? 1;
  for (let y = 0; y < boxModules; y++) {
    for (let x = 0; x < boxModules; x++) {
      const ly = Math.min(lh - 1, Math.floor((y * lh) / boxModules));
      const lx = Math.min(lw - 1, Math.floor((x * lw) / boxModules));
      const my = startY + y;
      const mx = startX + x;
      if (out[my]) out[my][mx] = Boolean(logo[ly]?.[lx]);
    }
  }
  return out;
}

/** Content length bounds for common 1D/2D symbologies (#98). */
export const BARCODE_LENGTH_BOUNDS: Record<string, { min: number; max: number; label: string }> = {
  code128: { min: 1, max: 48, label: "Code 128（常规上限约 48 字符）" },
  gs1_128: { min: 2, max: 60, label: "GS1-128" },
  code39: { min: 1, max: 43, label: "Code 39（1–43 字符）" },
  code93: { min: 1, max: 47, label: "Code 93（1–47 字符）" },
  codabar: { min: 3, max: 22, label: "Codabar（含起止符 3–22）" },
  code11: { min: 1, max: 121, label: "Code 11" },
  msi: { min: 1, max: 55, label: "MSI" },
  industrial2of5: { min: 2, max: 30, label: "工业 2/5" },
  standard2of5: { min: 1, max: 30, label: "标准 2/5" },
  interleaved2of5: { min: 2, max: 20, label: "交叉 2/5（偶数位）" },
  itf14: { min: 14, max: 14, label: "ITF-14（14 位）" },
  ean13: { min: 12, max: 13, label: "EAN-13（12 或 13 位）" },
  ean8: { min: 7, max: 8, label: "EAN-8（7 或 8 位）" },
  upca: { min: 11, max: 12, label: "UPC-A（11 或 12 位）" },
  upce: { min: 6, max: 8, label: "UPC-E（6–8 位）" },
  qrcode: { min: 1, max: 2953, label: "QR Code（最大 2953 字节 @L）" },
  datamatrix: { min: 1, max: 2335, label: "DataMatrix（最大 2335 数字字母）" },
  pdf417: { min: 1, max: 1800, label: "PDF417（最大约 1850 字符）" },
  aztec: { min: 1, max: 3067, label: "Aztec Code" },
  maxicode: { min: 1, max: 150, label: "MaxiCode（最多 150 字符 / 84 码字）" },
  micropdf417: { min: 1, max: 366, label: "MicroPDF417（最多 366 数字）" },
  pharmacode: { min: 1, max: 6, label: "Pharmacode 数值（1–131070）" },
  dotcode: { min: 1, max: 2400, label: "DotCode" },
  microqrcode: { min: 1, max: 35, label: "Micro QR（视版本 M1–M4 容量）" },
};

const NUMERIC_CHARSET_TYPES = new Set([
  "interleaved2of5", "industrial2of5", "standard2of5", "itf14", "ean13", "ean8", "upca", "upce",
  "msi", "code11", "pharmacode", "pharmacode2", "telepenNumeric", "telepenNumeric",
]);

export function contentLengthStatus(type: string, content: string): { length: number; min: number; max: number; ok: boolean; message: string } {
  const b = BARCODE_LENGTH_BOUNDS[type] ?? { min: 1, max: 999, label: type };
  const length = (content ?? "").length;
  const ok = length >= b.min && length <= b.max;
  return {
    length,
    min: b.min,
    max: b.max,
    ok,
    message: ok ? `${b.label}：当前 ${length} 位（允许 ${b.min}–${b.max}）` : `长度超限或不足：当前 ${length} 位，${b.label}`,
  };
}

/** Per-symbology character-class filter for real-time mask interception (#110). */
export function filterContentBySymbologyMask(type: string, raw: string): { value: string; rejectedCount: number } {
  let value = raw;
  const re = NUMERIC_CHARSET_TYPES.has(type)
    ? /[^0-9]/g
    : type === "code39"
      ? /[^A-Z0-9 $./+%-]/gi
      : type === "gs1databar"
        ? /[^0-9()]/g
        : /[^\x20-\x7E]/g;
  if (type === "code39") value = value.toUpperCase();
  value = value.replace(re, "");
  return { value, rejectedCount: raw.length - value.length };
}

export interface BarcodeBarSummary {
  barCount: number;
  moduleUnitsWide: number;
  narrowBarDots: number;
  narrowBarMm: number;
  totalDotsWide: number;
  totalMmWide: number;
  modulesHigh?: number;
  summaryText: string;
}

const TYPE_TO_BCID: Record<string, string> = {
  code128: "code128",
  gs1_128: "gs1-128",
  code39: "code39",
  code93: "code93",
  codabar: "codabar",
  code11: "code11",
  msi: "msi",
  industrial2of5: "industrial2of5",
  standard2of5: "standard2of5",
  interleaved2of5: "interleaved2of5",
  ean13: "ean13",
  ean8: "ean8",
  upca: "upca",
  upce: "upce",
  pdf417: "pdf417",
  micropdf417: "micropdf417",
  datamatrix: "datamatrix",
  qrcode: "qrcode",
  aztec: "azteccode",
  microqrcode: "microqrcode",
  dotcode: "dotcode",
};

export function barcodeBcidForType(type: string): string {
  const exact: Record<string, string> = {
    standard2of5: "iata2of5",
    codabar: "rationalizedCodabar",
    logmars: "code39",
    codablock: "codablockf",
    code49: "code49",
    upcEanExtension: "ean5",
    gs1_128: "gs1-128",
    aztec: "azteccode",
    itf14: "interleaved2of5",
  };
  return exact[type] ?? TYPE_TO_BCID[type] ?? type;
}

/** Bar/module summary computed from the real bwip encoding (#107). */
export function barcodeBarSummary(type: string, content: string, p: BarcodeAdvancedProps & { moduleWidth?: number; height?: number; magnification?: number }, dpmm: number): BarcodeBarSummary | null {
  if (!content) return null;
  try {
    const opts: Record<string, unknown> = { bcid: barcodeBcidForType(type), text: type === "gs1databar" ? toDataBarBwipText(content) : content };
    if (type === "gs1databar") {
      const st = bwipjs.raw({ bcid: "databaromni", text: toDataBarBwipText(content) } as never) as { pixs?: number[]; pixx?: number; pixy?: number }[];
      if (st?.[0]?.pixs && st[0].pixx && st[0].pixy) return summaryFromMatrix(st[0].pixx, st[0].pixy, p, dpmm);
    }
    if (type === "pharmacode" && p.pharmacodeBarCount) {
      const found = findPharmacodeValueForBarCount(p.pharmacodeBarCount);
      if (found) opts.text = found.value;
    }
    const raw = bwipjs.raw(opts as never) as {
      sbs?: number[]; bhs?: number[]; pixs?: number[] | Uint8Array; pixx?: number; pixy?: number;
    }[];
    const s = raw?.[0];
    if (!s) return null;
    if (s.pixs && s.pixx && s.pixy) return summaryFromMatrix(s.pixx, s.pixy, p, dpmm);
    if (!s.sbs) return null;
    const totalUnits = s.sbs.reduce((a, b) => a + Math.max(0, b), 0);
    const narrowUnits = Math.min(...s.sbs.filter((n) => n > 0));
    const scale = Math.max(1, p.moduleWidth ?? 3);
    const narrowDots = Math.max(1, Math.round(narrowUnits * scale));
    const totalDots = Math.round((totalUnits / narrowUnits) * narrowDots);
    const bars = s.sbs.filter((_, i) => i % 2 === 0 && (s.sbs?.[i] ?? 0) > 0).length;
    return {
      barCount: bars,
      moduleUnitsWide: totalUnits,
      narrowBarDots: narrowDots,
      narrowBarMm: narrowDots / (dpmm || 8),
      totalDotsWide: totalDots,
      totalMmWide: totalDots / (dpmm || 8),
      summaryText: `共 ${bars} 根黑条 · 总模块数 ${totalUnits} · 窄条 ${narrowDots} dots（${(narrowDots / (dpmm || 8)).toFixed(2)} mm）· 条码总宽 ${(totalDots / (dpmm || 8)).toFixed(2)} mm`,
    };
  } catch {
    return null;
  }
}

function summaryFromMatrix(pixx: number, pixy: number, p: BarcodeAdvancedProps & { magnification?: number }, dpmm: number): BarcodeBarSummary {
  const mag = Math.max(1, p.magnification ?? 3);
  const totalDots = pixx * mag;
  return {
    barCount: 0,
    moduleUnitsWide: pixx,
    narrowBarDots: mag,
    narrowBarMm: mag / (dpmm || 8),
    totalDotsWide: totalDots,
    totalMmWide: totalDots / (dpmm || 8),
    modulesHigh: pixy,
    summaryText: `矩阵 ${pixx} × ${pixy} 模块 · 模块 ${mag} dots（${(mag / (dpmm || 8)).toFixed(2)} mm）· 符号宽 ${(totalDots / (dpmm || 8)).toFixed(2)} mm`,
  };
}

const pharmacodeCache = new Map<number, { value: string; bars: number }>();

function countBarsInSbs(sbs: number[] | undefined): number {
  if (!sbs) return 0;
  let count = 0;
  for (let i = 0; i < sbs.length; i += 2) if ((sbs[i] ?? 0) > 0) count++;
  return count;
}

/** Finds a numeric value that encodes to exactly `targetBars` (2–16) bars in Pharmacode (#116). */
export function findPharmacodeValueForBarCount(targetBars: number): { value: string; bars: number } | null {
  if (!Number.isInteger(targetBars) || targetBars < 2 || targetBars > 16) return null;
  const hit = pharmacodeCache.get(targetBars);
  if (hit) return hit;
  try {
    // k consecutive 1-bits (value 2^k − 1, within 3..65535 ⊂ 3..131070) encodes to k bars.
    const direct = String(Math.pow(2, targetBars) - 1);
    const r = bwipjs.raw({ bcid: "pharmacode", text: direct } as never) as { sbs?: number[] }[];
    const bars = countBarsInSbs(r?.[0]?.sbs);
    if (bars === targetBars) {
      const out = { value: direct, bars };
      pharmacodeCache.set(targetBars, out);
      return out;
    }
    for (let v = 3; v <= 131070; v++) {
      const rr = bwipjs.raw({ bcid: "pharmacode", text: String(v) } as never) as { sbs?: number[] }[];
      const bcount = countBarsInSbs(rr?.[0]?.sbs);
      if (bcount === targetBars) {
        const out = { value: String(v), bars: bcount };
        pharmacodeCache.set(targetBars, out);
        return out;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** ITF-14 style narrow/wide bar summary or ladder/fence print orientation advice (#118). */
export function barcodeOrientationAdvice(rotation: string): { kind: "ladder" | "picket"; title: string; advice: string } {
  const ladder = rotation === "N" || rotation === "I";
  return ladder
    ? {
        kind: "ladder",
        title: "梯向打印（Ladder / 条码方向顺走纸）",
        advice: "黑条与打印头线方向一致（平行打印头元件排列方向），热敏单点发热一致，条宽精度最高、耐刮擦一致性更好，适合高精度一维码。",
      }
    : {
        kind: "picket",
        title: "栅栏向打印（Picket Fence / 条码横跨走纸）",
        advice: "黑条与走纸方向垂直，打印速度快、同面积标签可排更多位元，但走纸抖动与碳带褶皱可能造成单条局部断墨，建议校验模块宽度 ≥2 dots 并开启适度浓度。",
      };
}

/** Cross-symbology lossless parameter migration (#113). */
export function migrateSymbologyProps(
  fromType: string,
  toType: string,
  props: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const copyKeys = [
    "height", "moduleWidth", "magnification", "magnificationMultiplier", "rotation", "printInterpretation",
    "printInterpretationAbove", "hriFontHeight", "hriStandalone", "quietZoneModules", "quietZoneLeft",
    "quietZoneRight", "quietZoneTop", "quietZoneBottom", "wideRatio", "barcodeInkColor", "barcodeBgColor",
    "bearerBarWidth", "checkDigitMode",
  ];
  for (const k of copyKeys) if (props[k] !== undefined) out[k] = props[k];

  const from2d = fromType === "qrcode" || fromType === "datamatrix" || fromType === "pdf417" || fromType === "aztec" || fromType === "micropdf417";
  const to2d = toType === "qrcode" || toType === "datamatrix" || toType === "pdf417" || toType === "aztec" || toType === "micropdf417";
  // Module size mapping between 1D moduleWidth and 2D magnification/uniform dimension.
  if (to2d && !from2d) {
    const mw = Number(props.moduleWidth ?? 3);
    if (toType === "datamatrix") out.dimension = Math.max(2, Math.min(12, Math.round(mw)));
    else if (toType === "pdf417") {
      out.moduleWidth = Math.max(2, Math.round(mw));
      delete out.magnification;
    } else out.magnification = Math.max(1, Math.min(10, Math.round(mw)));
    delete out.moduleWidth;
  } else if (!to2d && from2d) {
    const mag = Number(props.magnification ?? props.dimension ?? 3);
    out.moduleWidth = Math.max(1, Math.min(10, Math.round(mag)));
    delete out.magnification;
  }
  if (toType !== "interleaved2of5" && toType !== "code39" && toType !== "codabar") delete out.wideRatio;
  const filtered = filterContentBySymbologyMask(toType, String(props.content ?? ""));
  out.content = filtered.value;
  return out;
}

/** PDF417 error-correction level suggestion 0–8 (#132). */
export function pdf417EcLevelAdvice(textLength: number): { level: number; reason: string; ecCodewords: number } {
  let level: number;
  if (textLength <= 20) level = 2;
  else if (textLength <= 50) level = 3;
  else if (textLength <= 110) level = 4;
  else if (textLength <= 220) level = 5;
  else if (textLength <= 450) level = 6;
  else level = 7;
  return {
    level,
    ecCodewords: Math.pow(2, level + 1),
    reason: `按内容长度 ${textLength} 字符建议纠错等级 ${level}（${Math.pow(2, level + 1)} 个纠错码字，兼顾恢复力与符号尺寸）`,
  };
}

/** PDF417 column & row-multiplier geometry tuned to target W/H aspect ratio (#133). */
export function pdf417AspectGeometry(opts: {
  textLength: number;
  securityLevel: number;
  moduleWidthDots: number;
  rowHeightDots: number;
  targetAspect: number;
  maxColumns?: number;
}): { columns: number; rowHeight: number; aspectRatio: number; rows: number; fits: boolean } {
  const ecLevel = Math.max(0, Math.min(8, Math.round(opts.securityLevel)));
  const k = Math.pow(2, ecLevel + 1);
  const approxCw = Math.max(2, Math.ceil(opts.textLength / 2) + 2);
  const target = Math.max(1.2, Math.min(12, opts.targetAspect));
  let best: { columns: number; rowHeight: number; aspectRatio: number; rows: number; fits: boolean; score: number } | null = null;
  for (let columns = 1; columns <= (opts.maxColumns ?? 12); columns++) {
    const rowWidthModules = (columns + 2) * 17 + 69;
    const minDataCw = approxCw + 1;
    for (let rows = Math.max(3, Math.ceil((minDataCw + k) / columns)); rows <= 90; rows++) {
      const dataCapacity = columns * rows - k;
      if (dataCapacity < minDataCw) continue;
      const naturalH = rows * opts.rowHeightDots;
      const naturalW = rowWidthModules * opts.moduleWidthDots;
      void naturalW; void naturalH;
      // Choose integer row height multiplier (in dots) closest to target aspect.
      const targetRowHeight = Math.max(1, Math.round((naturalW / target) / rows));
      const h = targetRowHeight * rows;
      const aspect = naturalW / h;
      const score = Math.abs(Math.log(aspect / target)) + (dataCapacity < approxCw + 8 ? 2 : 0);
      if (!best || score < best.score) {
        best = { columns, rowHeight: targetRowHeight, aspectRatio: aspect, rows, fits: dataCapacity >= minDataCw, score };
      }
    }
  }
  if (!best) {
    const cols = 4;
    return { columns: cols, rowHeight: opts.rowHeightDots, aspectRatio: 3, rows: 10, fits: false };
  }
  return { columns: best.columns, rowHeight: best.rowHeight, aspectRatio: Number(best.aspectRatio.toFixed(2)), rows: best.rows, fits: best.fits };
}

/** MaxiCode mode 2/3 structured SCM payload builder (`postal` GS `country` GS `service` GS `message`). */
export function buildMaxicodeScmContent(postalCode: string, countryCode: string, serviceClass: string, message: string): string {
  const gs = "\u001d";
  const pc = postalCode.trim();
  const cc = (countryCode.trim() || "840").padStart(3, "0").slice(-3);
  const sc = (serviceClass.trim() || "001").padStart(3, "0").slice(-3);
  return `${pc}${gs}${cc}${gs}${sc}${gs}${message}`;
}

export function maxicodeModeAdvice(mode: number): string {
  switch (mode) {
    case 2:
      return "模式 2：数字邮政编码（1–9 位邮编 + GS + 3 位国家码 + 3 位服务等级 + GS + 消息），结构化自动排版主消息。";
    case 3:
      return "模式 3：字母数字邮政编码（6 位以内邮编 + GS + 3 位国家码 + 3 位服务等级 + GS + 消息），纠错能力同模式 2。";
    case 5:
      return "模式 5：增强型纠错（ECC 200 增强），无强制 SCM 主消息格式，适合高密度可靠性优先场景。";
    default:
      return "模式 4：标准纠错（ECC 200），适合一般运输/仓储数据载荷。";
  }
}

/** Macro PDF417 raw codeword stream + exact capacity geometry (#128 PDF417 SA / #135 File ID). */
function toBase900Width(value: number, width: number): number[] {
  const out = new Array<number>(width).fill(0);
  let n = Math.max(0, Math.floor(value));
  for (let i = width - 1; i >= 0; i--) {
    out[i] = n % 900;
    n = Math.floor(n / 900);
  }
  return out;
}

const textCharCw = (s: string) => [...s].flatMap((ch) => [913, ch.charCodeAt(0) & 0xff]);

export function buildPdf417MacroRaw(opts: {
  text: string;
  fileId?: string;
  segmentIndex?: number;
  segmentTotal?: number;
  lastSegment?: boolean;
  securityLevel?: number;
}): { rawText: string; columns: number; rows: number; eclevel: number } {
  const fileId = (opts.fileId ?? "F1").trim() || "F1";
  const idx = Math.max(0, Math.min(15, Math.floor(opts.segmentIndex ?? 0)));
  const total = Math.max(idx + 1, Math.min(16, Math.floor(opts.segmentTotal ?? idx + 1)));
  const seqCws = toBase900Width(Number(`1${idx}`), 2);
  // Optional field 1 = segment count (numeric compaction of '1'+count in base 900).
  const countDigits = `1${total}`;
  const countCws = toBase900Width(Number(countDigits), countDigits.length <= 1 ? 1 : 2);
  const optional: number[] = [923, 1, ...countCws];
  const dataCws = [
    ...textCharCw(opts.text ?? ""),
    928,
    ...seqCws,
    ...textCharCw(fileId),
    ...optional,
    ...(opts.lastSegment ? [922] : []),
  ];
  const neededN = dataCws.length + 1; // +1 for bwip's leading length codeword
  for (let ec = Math.max(0, Math.min(8, opts.securityLevel ?? 2)); ec <= 8; ec++) {
    const k = Math.pow(2, ec + 1);
    for (let columns = 1; columns <= 30; columns++) {
      for (let rows = 3; rows <= 90; rows++) {
        if (columns * rows - k === neededN) {
          return {
            rawText: dataCws.map((c) => `^${String(c).padStart(3, "0")}`).join(""),
            columns,
            rows,
            eclevel: ec,
          };
        }
      }
    }
  }
  throw new Error("Macro PDF417 数据流超出可用行数/列数组合，请减少单段文本长度");
}

/** MicroPDF417 Macro File ID via raw codewords (Macro control 928 + 901 byte-compaction File ID). */
function byteCompaction901(bytes: number[]): number[] {
  const out: number[] = [901];
  let i = 0;
  for (; i + 6 <= bytes.length; i += 6) {
    let v = 0n;
    for (let j = 0; j < 6; j++) v = (v << 8n) | BigInt(bytes[i + j] ?? 0);
    const group = new Array<number>(5).fill(0);
    for (let k = 4; k >= 0; k--) {
      group[k] = Number(v % 900n);
      v /= 900n;
    }
    out.push(...group);
  }
  for (; i < bytes.length; i++) out.push((bytes[i] ?? 0) & 0xff);
  return out;
}

export function buildMicroPdfMacroRaw(opts: { text: string; fileId: string; columns?: number }): { rawText: string; columns: number } {
  const fileBytes = [...new TextEncoder().encode(opts.fileId.trim() || "F1")];
  const textBytes = [...new TextEncoder().encode(opts.text ?? "")];
  // MicroPDF417 text compaction ALPHA pairs for ASCII fallback via 900 latch then pairs where possible:
  // Use 901 byte compaction for reliable byte-exact encoding on MicroPDF417 too.
  const dataCws = [
    ...byteCompaction901(textBytes),
    928,
    ...toBase900Width(10, 2), // sequence index 0 ('1' + '0')
    ...byteCompaction901(fileBytes),
    922,
  ];
  const columns = opts.columns ?? 2;
  return { rawText: dataCws.map((c) => `^${String(c).padStart(3, "0")}`).join(""), columns };
}

/** Scan grade reference estimate (#150): parameter-based preview grade A–F (not a lab verifier). */
export function barcodeGradeEstimate(opts: {
  narrowBarMm: number;
  quietZoneOk: boolean;
  contrast: BarcodeContrastAssessment;
  dotsPerModule: number;
  decodeVerified?: boolean;
}): { grade: "A" | "B" | "C" | "D" | "F"; score: number; notes: string[] } {
  const notes: string[] = [];
  let points = 4.0; // A baseline
  if (opts.narrowBarMm < 0.17) { points -= 2.5; notes.push("窄条 X 尺寸过小（<0.17mm），物理印痕公差敏感"); }
  else if (opts.narrowBarMm < 0.25) { points -= 1; notes.push("窄条 X 尺寸偏小（<0.25mm）"); }
  if (opts.dotsPerModule < 2) { points -= 1.5; notes.push("每模块点数 <2 dots，量化台阶粗糙"); }
  if (!opts.quietZoneOk) { points -= 1.5; notes.push("静区余量不足"); }
  if (opts.contrast.wcagRatio < 3) { points -= 2.5; notes.push("墨色与底色对比严重不足"); }
  else if (opts.contrast.wcagRatio < 4.5) { points -= 1; notes.push("对比度中等"); }
  if (opts.contrast.redLaserRisk) { points -= 2; notes.push("红光扫描可读性风险"); }
  if (opts.decodeVerified === false) { points -= 4; notes.push("编码未能通过本地解码回读"); }
  points = Math.max(0, Math.min(4, points));
  const grade = points >= 3.5 ? "A" : points >= 2.5 ? "B" : points >= 1.5 ? "C" : points >= 0.5 ? "D" : "F";
  return { grade, score: Number(points.toFixed(2)), notes };
}

/** QR module capacity percentage for #145 live capacity meter. */
export function barcodeCapacityInfo(type: string, text: string, p: BarcodeAdvancedProps & { errorCorrection?: string; securityLevel?: number; columns?: number; qrVersion?: number }): { usedPercent: number; detail: string } {
  if (type === "qrcode") {
    const ec = ((p.errorCorrection as string) || "M").toUpperCase();
    const ecLevel = (ec === "L" || ec === "M" || ec === "Q" || ec === "H" ? ec : "M") as "L" | "M" | "Q" | "H";
    const ver = p.qrVersion && p.qrVersion >= 1 && p.qrVersion <= 40 ? p.qrVersion : 40;
    try {
      const capBits = qrVersionCapacityBits(ver, ecLevel);
      const needBits = qrRequiredDataBits({ content: text, ecLevel, version: ver, mode: p.qrEncodingMode, eci: p.eciNumber, fnc1First: p.qrFnc1First, fnc1Second: p.qrFnc1Second }, ver).bits;
      const usedPercent = Math.min(100, Math.max(0, Math.round((needBits / Math.max(1, capBits)) * 100)));
      return { usedPercent, detail: `占用 ${needBits} / ${capBits} bits（版本 ${ver} · 纠错 ${ecLevel}）` };
    } catch {
      return { usedPercent: 100, detail: "内容超出当前版本/纠错容量" };
    }
  }
  if (type === "pdf417") {
    const cols = Math.max(1, p.columns || 4);
    const k = Math.pow(2, Math.max(0, Math.min(8, p.securityLevel ?? 2)) + 1);
    const approxCw = Math.ceil(text.length / 2) + 2 + k;
    const maxCw = cols * 20;
    const pct = Math.min(100, Math.round((approxCw / Math.max(1, maxCw)) * 100));
    return { usedPercent: pct, detail: `估算码字 ${approxCw}（含 ${k} 纠错码字），按 ${cols} 列常规 20 行容量约 ${maxCw} 码字` };
  }
  return { usedPercent: 0, detail: "" };
}
