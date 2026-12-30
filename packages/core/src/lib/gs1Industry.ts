/**
 * Industry identifier packages built on top of the GS1 core:
 *  - GS1 Composite (GS1-128 / EAN-13 linear + 2D composite)
 *  - HIBC LIC (healthcare primary + secondary, mod-43 check character)
 *  - HIBC PAS (Provider Applications Standard)
 *  - EU FMD (DataMatrix: 01 / 21 / 10 / 17)
 *  - China drug traceability code (20 digits)
 *  - PTI (Produce Traceability Initiative: 01 / 10 / 37 / optional 21)
 *  - DPM (Direct Part Marking) small-module presets
 *
 * Pure data + validation; no UI or printer I/O. These helpers verify
 * structure and check characters, and are evidence aids only — they do not
 * constitute regulatory certification.
 */
import {
  GS1_GS,
  gtin14WithCheck,
  mod10CheckDigit,
  parseGs1ToSegments,
  segmentsToContent,
  segmentsToElementString,
  validateGs1Segment,
  type Gs1Segment,
} from "./gs1";

export interface BuildResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Encoded data stream (without human-readable parentheses where applicable). */
  payload?: string;
  /** Human-readable element string. */
  hri?: string;
}

function fail(errors: string[], warnings: string[] = []): BuildResult {
  return { ok: false, errors, warnings };
}

// ── HIBC shared ─────────────────────────────────────────────────────────────

/** HIBC mod-43 value table (ANSI/HIBC 2.6 Appendix B). */
export const HIBC_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";
const HIBC_ALLOWED = /^[0-9A-Z\-. $/+%]+$/;

/** Mod-43 check character over the complete data string (including '+', '/'). */
export function hibcCheckCharacter(data: string): string | null {
  if (data === "" || !HIBC_ALLOWED.test(data)) return null;
  let sum = 0;
  for (const ch of data) {
    const value = HIBC_CHARSET.indexOf(ch);
    if (value < 0) return null;
    sum += value;
  }
  return HIBC_CHARSET[sum % 43] ?? null;
}

/** Verify the trailing mod-43 check character of a HIBC symbol. */
export function verifyHibcCheck(payload: string): boolean {
  if (payload.length < 2) return false;
  const body = payload.slice(0, -1);
  const check = hibcCheckCharacter(body);
  return check !== null && check === payload.slice(-1);
}

export type HibcExpiryFormat = "YYMMDD" | "YYJJJ" | "MMYY" | "MMDDYY" | "none";

const HIBCC_LIC_SECONDARY_PREFIX: Record<Exclude<HibcExpiryFormat, "none">, string> = {
  MMYY: "$$",
  MMDDYY: "$$2",
  YYMMDD: "$$3",
  YYJJJ: "$$5",
};

export interface HibcLicInput {
  /** 4-character Labeler Identification Code; first character alphabetic. */
  lic: string;
  /** Product / catalog number, 1-18 alphanumeric characters. */
  pcn: string;
  /** Unit-of-measure digit 0-9. */
  uom: string;
  lot?: string;
  expiry?: string;
  expiryFormat?: HibcExpiryFormat;
}

/**
 * HIBC LIC (Labeler Identification Code) data structure.
 * Primary-only input yields `+LIC PCN UOM C`; with lot/expiry it yields the
 * concatenated primary/secondary form `+LIC PCN UOM/$$3 YYMMDD LOT C`.
 */
export function buildHibcLic(input: HibcLicInput): BuildResult {
  const lic = input.lic.trim().toUpperCase();
  const pcn = input.pcn.trim().toUpperCase();
  const uom = input.uom.trim();
  const lot = (input.lot ?? "").trim().toUpperCase();
  const expiry = (input.expiry ?? "").trim();
  const expiryFormat = input.expiryFormat ?? (expiry !== "" ? "YYMMDD" : "none");
  const errors: string[] = [];
  if (!/^[A-Z][A-Z0-9]{3}$/.test(lic)) errors.push("LIC must be 4 characters and start with a letter");
  if (!/^[A-Z0-9]{1,18}$/.test(pcn)) errors.push("PCN must be 1-18 letters or digits");
  if (!/^[0-9]$/.test(uom)) errors.push("UOM must be a single digit 0-9");
  if (lot !== "" && !/^[0-9A-Z\-. $/+%]{1,18}$/.test(lot)) errors.push("Lot must be 1-18 HIBC characters");
  const hasSecondary = lot !== "" || expiry !== "";
  if (hasSecondary && lot === "") errors.push("Secondary data needs a lot/batch number");
  let secondary = "";
  if (hasSecondary && expiryFormat === "none") {
    secondary = `$$7${lot}`;
  } else if (expiry !== "") {
    if (!/^\d+$/.test(expiry)) errors.push("Expiry must be numeric");
    else if (expiryFormat === "YYMMDD" && !/^\d{6}$/.test(expiry)) errors.push("Expiry must be YYMMDD (6 digits)");
    else if (expiryFormat === "YYJJJ" && !/^\d{5}$/.test(expiry)) errors.push("Expiry must be YYJJJ (5 digits)");
    else if (expiryFormat === "MMYY" && !/^\d{4}$/.test(expiry)) errors.push("Expiry must be MMYY (4 digits)");
    else if (expiryFormat === "MMDDYY" && !/^\d{6}$/.test(expiry)) errors.push("Expiry must be MMDDYY (6 digits)");
    const prefix = expiryFormat === "none" ? "$$7" : HIBCC_LIC_SECONDARY_PREFIX[expiryFormat];
    secondary = `${prefix}${expiry}${lot}`;
  }
  if (errors.length > 0) return fail(errors);
  const primary = `+${lic}${pcn}${uom}`;
  const body = hasSecondary ? `${primary}/${secondary}` : primary;
  const check = hibcCheckCharacter(body);
  if (check === null) return fail(["Invalid HIBC characters"]);
  const payload = `${body}${check}`;
  const warnings = hasSecondary ? [] : ["Primary-only HIBC LIC symbol has no lot or expiry traceability data"];
  return { ok: true, errors: [], warnings, payload, hri: payload };
}

export interface HibcPasField {
  /** "What" flag: 1-3 alphanumeric characters describing the following data. */
  what: string;
  data: string;
}

export interface HibcPasInput {
  /** "Where" flag: 1-3 alphanumeric characters. */
  where: string;
  fields: HibcPasField[];
}

/**
 * HIBC PAS (Provider Applications Standard) combined data structure:
 * `+/<Where><What1><D1>/<What2><D2>...<Check>`.
 */
export function buildHibcPas(input: HibcPasInput): BuildResult {
  const errors: string[] = [];
  const where = input.where.trim().toUpperCase();
  if (!/^[0-9A-Z]{1,3}$/.test(where)) errors.push("Where flag must be 1-3 letters or digits");
  if (!Array.isArray(input.fields) || input.fields.length === 0) {
    errors.push("At least one application data field is required");
    return fail(errors);
  }
  if (input.fields.length > 8) errors.push("At most 8 application data fields are supported");
  const parts: string[] = [];
  for (const [index, field] of input.fields.entries()) {
    const what = field.what.trim().toUpperCase();
    const data = field.data.trim();
    if (!/^[0-9A-Z]{1,3}$/.test(what)) errors.push(`Field ${index + 1}: what flag must be 1-3 letters or digits`);
    if (data === "" || !HIBC_ALLOWED.test(data)) errors.push(`Field ${index + 1}: data must use HIBC characters`);
    if (data.length > 18) errors.push(`Field ${index + 1}: data must be at most 18 characters`);
    parts.push(`${what}${data}`);
  }
  if (errors.length > 0) return fail(errors);
  const body = `+/${where}${parts.join("/")}`;
  const check = hibcCheckCharacter(body);
  if (check === null) return fail(["Invalid HIBC characters"]);
  const payload = `${body}${check}`;
  return { ok: true, errors: [], warnings: [], payload, hri: payload };
}

/** Split a HIBC payload into its structural segments (structural check only). */
export interface HibcParseResult {
  valid: boolean;
  kind: "lic" | "pas" | "unknown";
  body: string;
  check: string;
  parts: string[];
}

export function parseHibc(payload: string): HibcParseResult {
  const trimmed = payload.trim();
  const valid = verifyHibcCheck(trimmed);
  const body = trimmed.slice(0, -1);
  const check = trimmed.slice(-1);
  const kind = body.startsWith("+/") ? "pas" : body.startsWith("+") ? "lic" : "unknown";
  return { valid, kind, body, check, parts: body.split("/").filter(Boolean) };
}

// ── GS1 elements helpers ────────────────────────────────────────────────────

function gs1FromSegments(segments: Gs1Segment[]): BuildResult {
  const errors: string[] = [];
  for (const segment of segments) {
    const error = validateGs1Segment(segment.ai, segment.value);
    if (error) errors.push(`(${segment.ai})${segment.value}: ${error}`);
  }
  if (errors.length > 0) return fail(errors);
  const content = segmentsToContent(segments);
  return {
    ok: true,
    errors: [],
    warnings: [],
    payload: content,
    hri: segmentsToElementString(segments),
  };
}

function normalizeGtinInput(raw: string): string {
  return gtin14WithCheck(raw.replace(/\s+/g, ""));
}

function checkFixedDigits(value: string): boolean {
  return /^[0-9]+$/.test(value);
}

// ── EU FMD ──────────────────────────────────────────────────────────────────

export interface EuFmdInput {
  gtin: string;
  serial: string;
  batch: string;
  /** Expiry as YYMMDD (GS1 AI 17). */
  expiry: string;
}

/** EU Falsified Medicines Directive DataMatrix payload: 01 + 21 + 10 + 17. */
export function buildEuFmd(input: EuFmdInput): BuildResult {
  const errors: string[] = [];
  const gtin = normalizeGtinInput(input.gtin);
  const serial = input.serial.trim();
  const batch = input.batch.trim();
  const expiry = input.expiry.trim();
  if (!/^\d{14}$/.test(gtin)) errors.push("GTIN must contain 8-14 digits");
  if (serial === "") errors.push("Serial number (21) is required");
  if (batch === "") errors.push("Batch number (10) is required");
  if (!/^\d{6}$/.test(expiry)) errors.push("Expiry (17) must be YYMMDD");
  if (errors.length > 0) return fail(errors);
  const segments: Gs1Segment[] = [
    { ai: "01", value: gtin },
    { ai: "21", value: serial },
    { ai: "10", value: batch },
    { ai: "17", value: expiry },
  ];
  const result = gs1FromSegments(segments);
  if (result.ok) {
    result.warnings.push("FMD structure only — verify against current EU safety features requirements before production");
  }
  return result;
}

// ── PTI ─────────────────────────────────────────────────────────────────────

export interface PtiInput {
  gtin: string;
  lot: string;
  /** Case / pallet item count encoded in AI (37). */
  quantity: string;
  serial?: string;
}

/** Produce Traceability Initiative label: (01) GTIN, (10) lot, (37) count, optional (21). */
export function buildPti(input: PtiInput): BuildResult {
  const gtin = normalizeGtinInput(input.gtin);
  const lot = input.lot.trim();
  const quantity = input.quantity.trim();
  const serial = (input.serial ?? "").trim();
  const segments: Gs1Segment[] = [
    { ai: "01", value: gtin },
    { ai: "10", value: lot },
    { ai: "37", value: quantity },
    ...(serial !== "" ? [{ ai: "21", value: serial }] : []),
  ];
  const errors: string[] = [];
  if (!/^\d{14}$/.test(gtin)) errors.push("GTIN must contain 8-14 digits");
  if (lot === "") errors.push("Lot (10) is required");
  if (!checkFixedDigits(quantity) || quantity === "") errors.push("Quantity (37) must be numeric");
  if (errors.length > 0) return fail(errors);
  return gs1FromSegments(segments);
}

// ── China drug traceability code ────────────────────────────────────────────

export interface ChinaDrugTraceInput {
  code: string;
}

/** Validate a 20-digit China drug traceability code (药品追溯码). */
export function buildChinaDrugTrace(input: ChinaDrugTraceInput): BuildResult {
  const code = input.code.replace(/\s+/g, "");
  if (!/^\d{20}$/.test(code)) {
    return fail(["China drug traceability code must be exactly 20 digits"]);
  }
  return { ok: true, errors: [], warnings: [], payload: code, hri: code };
}

// ── GS1 Composite ───────────────────────────────────────────────────────────

export interface Gs1CompositeProfile {
  id: string;
  /** bwip-js bcid used to render the composite symbol. */
  bcid: string;
  standard: string;
}

export const GS1_COMPOSITE_PROFILES: readonly Gs1CompositeProfile[] = [
  { id: "gs1-128", bcid: "gs1-128composite", standard: "GS1-128 Composite" },
  { id: "ean13", bcid: "ean13composite", standard: "EAN-13 Composite" },
  { id: "databar-omni", bcid: "databaromnicomposite", standard: "GS1 DataBar Omnidirectional Composite" },
  { id: "databar-expanded", bcid: "databarexpandedcomposite", standard: "GS1 DataBar Expanded Composite" },
];

export interface Gs1CompositeInput {
  profile: string;
  /** Linear component: element string for GS1-128 profiles, digits for EAN-13. */
  linear: string;
  /** 2D composite component as a GS1 element string, e.g. "(10)LOT(17)271231". */
  composite: string;
}

/**
 * Compose the bwip-js composite payload. BWIPP expects linear and 2D element
 * strings separated by `|`; the linear part must be a valid GS1 element string
 * (GS1-128 profile), the 2D part is always a parenthesized GS1 element string.
 */
export function buildGs1Composite(input: Gs1CompositeInput): BuildResult & { bwipBcid?: string; bwipText?: string } {
  const profile = GS1_COMPOSITE_PROFILES.find((p) => p.id === input.profile);
  if (!profile) return fail([`Unknown GS1 Composite profile: ${input.profile}`]);
  const errors: string[] = [];
  let linear = input.linear.trim();
  const composite = input.composite.trim();
  if (linear === "" || linear.includes("|")) errors.push("Linear component is required and cannot contain |");
  if (composite === "") errors.push("Composite 2D component is required");
  if (profile.id === "ean13") {
    if (!/^\d{12,13}$/.test(linear)) errors.push("EAN-13 linear component must be 12 or 13 digits");
    else if (linear.length === 13 && mod10CheckDigit(linear.slice(0, 12)) !== linear[12]) errors.push("EAN-13 check digit is invalid");
  } else if (profile.id === "gs1-128") {
    if (!linear.startsWith("(") || parseGs1ToSegments(linear) === null) {
      errors.push("GS1-128 linear component must be a valid GS1 element string like (01)09501101530003(21)SERIAL");
    }
  } else if (profile.id === "databar-omni" || profile.id === "databar-expanded") {
    const onlyDigits = linear.replace(/[\s()\-]/g, "");
    if (/^\d{12,14}$/.test(onlyDigits) && /^\d+$/.test(onlyDigits)) {
      const body13 = (onlyDigits.length === 14 ? onlyDigits.slice(0, 13) : onlyDigits.padStart(13, "0")).padStart(13, "0");
      linear = `(01)${body13}${mod10CheckDigit(body13)}`;
    } else if (linear.startsWith("(01)")) {
      const segs = parseGs1ToSegments(linear);
      if (!segs || segs.length === 0 || segs[0]?.ai !== "01") {
        errors.push("DataBar linear component must start with a (01) GTIN");
      } else if (profile.id === "databar-omni" && segs.length !== 1) {
        errors.push("DataBar Omni linear component must contain only a (01) GTIN (12-14 digits or (01)GTIN)");
      } else {
        linear = segmentsToElementString(segs);
      }
    } else {
      errors.push("DataBar linear component must be a 12-14 digit GTIN or (01) element string");
    }
  }
  if (composite !== "" && (!composite.startsWith("(") || parseGs1ToSegments(composite) === null)) {
    errors.push("Composite component must be a valid GS1 element string like (10)LOT1(17)271231");
  }
  if (errors.length > 0) return fail(errors);
  const hri = `${linear}|${composite}`;
  return {
    ok: true,
    errors: [],
    warnings: [
      "GS1 Composite graphics are rendered with bwip-js and exported as an image; ZPL firmware does not print a native composite symbol",
    ],
    payload: `${linear}|${composite}`,
    hri,
    bwipBcid: profile.bcid,
    bwipText: `${linear}|${composite}`,
  };
}

// ── DPM small-size presets ─────────────────────────────────────────────────

export interface DpmPreset {
  id: string;
  carrier: "datamatrix" | "qrcode";
  /** X-dimension / module size in millimetres. */
  moduleMm: number;
  /** ECC level / quality value used by the object model. */
  quality: number;
  description: string;
}

export const DPM_PRESETS: readonly DpmPreset[] = [
  { id: "dm-020", carrier: "datamatrix", moduleMm: 0.2, quality: 200, description: "Micro DPM DataMatrix · 0.20 mm module · ECC 200" },
  { id: "dm-025", carrier: "datamatrix", moduleMm: 0.254, quality: 200, description: "Fine DPM DataMatrix · 0.254 mm (10 mil) module · ECC 200" },
  { id: "dm-033", carrier: "datamatrix", moduleMm: 0.33, quality: 200, description: "Standard DPM DataMatrix · 0.33 mm module · ECC 200" },
  { id: "dm-038", carrier: "datamatrix", moduleMm: 0.38, quality: 200, description: "Laser/ink DPM DataMatrix · 0.38 mm module · ECC 200" },
  { id: "qr-033", carrier: "qrcode", moduleMm: 0.33, quality: 200, description: "Fine DPM QR · 0.33 mm module · ECC 200" },
];

/**
 * Translate a DPM preset to object props at the label's density.
 * `dimension` for DataMatrix is the module width in printer dots.
 */
export function dpmPresetProps(
  presetId: string,
  dpmm: number,
): { ok: boolean; carrier?: DpmPreset["carrier"]; moduleMm?: number; props?: Record<string, unknown> } {
  const preset = DPM_PRESETS.find((p) => p.id === presetId);
  if (!preset) return { ok: false };
  const dimension = Math.max(1, Math.round(preset.moduleMm * dpmm));
  const props =
    preset.carrier === "datamatrix"
      ? { dimension, quality: preset.quality, gs1: true, aspectRatio: 1 }
      : { moduleMm: preset.moduleMm, quality: preset.quality };
  return { ok: true, carrier: preset.carrier, moduleMm: preset.moduleMm, props };
}

// ── Profile summary for the UI ──────────────────────────────────────────────

export type IndustryProfileId =
  | "gs1-composite"
  | "hibc-lic"
  | "hibc-pas"
  | "eu-fmd"
  | "cn-drug-trace"
  | "pti"
  | "dpm";

export interface IndustryProfile {
  id: IndustryProfileId;
  title: string;
  standard: string;
  carrier: string;
  description: string;
}

export const INDUSTRY_PROFILES: readonly IndustryProfile[] = [
  {
    id: "gs1-composite",
    title: "GS1 Composite",
    standard: "GS1 General Specifications · Composite",
    carrier: "GS1-128/EAN-13 + 2D composite",
    description: "Linear barcode plus linked 2D composite component; export as SVG/PNG.",
  },
  {
    id: "hibc-lic",
    title: "HIBC LIC",
    standard: "ANSI/HIBC 2.6",
    carrier: "Code 128 / DataMatrix / QR",
    description: "Healthcare labeler code with lot and expiry, mod-43 check character.",
  },
  {
    id: "hibc-pas",
    title: "HIBC PAS",
    standard: "ANSI/HIBC 5.0 · Provider Applications Standard",
    carrier: "DataMatrix / QR / Code 128",
    description: "Where/what flagged application data with mod-43 check character.",
  },
  {
    id: "eu-fmd",
    title: "EU FMD",
    standard: "EU Falsified Medicines Directive",
    carrier: "GS1 DataMatrix",
    description: "Pharmaceutical product code: 01 GTIN, 21 serial, 10 batch, 17 expiry.",
  },
  {
    id: "cn-drug-trace",
    title: "China drug trace",
    standard: "药品追溯码（20 位）",
    carrier: "Code 128",
    description: "20-digit China drug traceability code.",
  },
  {
    id: "pti",
    title: "PTI",
    standard: "Produce Traceability Initiative",
    carrier: "GS1-128 / GS1 DataMatrix",
    description: "GTIN, lot, item count and optional serial for produce case labels.",
  },
  {
    id: "dpm",
    title: "DPM presets",
    standard: "Direct Part Marking",
    carrier: "DataMatrix / QR",
    description: "Small-module presets for direct part marking at the label density.",
  },
];

/** GS1 element string helper exposed for callers that need a canonical HRI. */
export function canonicalGs1Element(content: string): string | null {
  const segs = parseGs1ToSegments(content);
  return segs && segs.length > 0 ? segmentsToElementString(segs) : null;
}

export { GS1_GS };