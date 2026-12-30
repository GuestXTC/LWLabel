/**
 * Pure TypeScript QR Code model 2 encoder built on ZXing's low-level primitives
 * (version tables, Reed-Solomon GF(256) and matrix placement/masking).
 *
 * Exists because BWIPP/ZPL QR cannot express several barcode parameters on
 * their own: locked symbol version 1-40, forced data encoding mode (numeric /
 * alphanumeric / byte / kanji), explicit ECI indicator, FNC1 in first or second
 * position, structured append header and explicit mask selection. The same
 * module matrix feeds the canvas preview and the printer `^GFA` raster so what
 * you see is exactly what prints.
 */
import * as z from "@zxing/library";
import { QR_KANJI_SJIS } from "./qrKanjiSJIS";

export type QrCustomEcLevel = "L" | "M" | "Q" | "H";
export type QrCustomMode = "auto" | "numeric" | "alphanumeric" | "byte" | "kanji";

export interface QrStructuredAppendInput {
  /** 0-based segment index (0..15). */
  index: number;
  /** Total segments (1..16). */
  total: number;
  /** Parity byte (0..255); computed by `qrSaParity(text)` when omitted by UI. */
  parity: number;
}

export interface QrCustomEncodeInput {
  content: string;
  ecLevel?: QrCustomEcLevel;
  /** Forced symbol version 1..40; undefined = smallest fitting version. */
  version?: number;
  /** Forced data mode; undefined/'auto' picks numeric/alphanumeric/byte (or kanji when all Kanji). */
  mode?: QrCustomMode;
  /** ECI designator (e.g. 26 = UTF-8, 20 = Shift-JIS, 3 = ISO-8859-1). */
  eci?: number;
  fnc1First?: boolean;
  fnc1Second?: boolean;
  structuredAppend?: QrStructuredAppendInput;
  /** ISO mask pattern 0..7 (ZPL `^BQ` mask uses the same 0..7 numbering). */
  mask?: number;
}

export interface QrCustomEncodeResult {
  matrix: boolean[][];
  version: number;
  mask: number;
  mode: Exclude<QrCustomMode, "auto">;
}

const ALNUM_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const ALNUM_INDEX: Record<string, number> = Object.fromEntries(
  [...ALNUM_CHARS].map((ch, i) => [ch, i]),
);

function ecObj(ec: QrCustomEcLevel) {
  switch (ec) {
    case "M":
      return z.QRCodeDecoderErrorCorrectionLevel.M;
    case "Q":
      return z.QRCodeDecoderErrorCorrectionLevel.Q;
    case "H":
      return z.QRCodeDecoderErrorCorrectionLevel.H;
    default:
      return z.QRCodeDecoderErrorCorrectionLevel.L;
  }
}

function modeObj(mode: Exclude<QrCustomMode, "auto">) {
  switch (mode) {
    case "numeric":
      return z.QRCodeMode.NUMERIC;
    case "alphanumeric":
      return z.QRCodeMode.ALPHANUMERIC;
    case "kanji":
      return z.QRCodeMode.KANJI;
    default:
      return z.QRCodeMode.BYTE;
  }
}

function isNumericText(s: string): boolean {
  return s.length > 0 && /^[0-9]+$/.test(s);
}

function isAlnumText(s: string): boolean {
  return s.length > 0 && [...s].every((ch) => ALNUM_INDEX[ch] !== undefined);
}

function sjisHexForChar(ch: string): number | null {
  const cp = ch.codePointAt(0) ?? 0;
  const hex = QR_KANJI_SJIS[String(cp)];
  return hex ? parseInt(hex, 16) : null;
}

function isAllKanji(s: string): boolean {
  const chars = [...s];
  return chars.length > 0 && chars.every((ch) => sjisHexForChar(ch) !== null);
}

function appendBits(target: z.BitArray, value: number, count: number): void {
  for (let i = count - 1; i >= 0; i--) {
    target.appendBit(((value >>> i) & 1) === 1);
  }
}

/** Byte values for BYTE mode under the requested ECI (or UTF-8 by default). */
function byteValuesForText(s: string, eci?: number): number[] {
  if (eci === 20) {
    const out: number[] = [];
    for (const ch of s) {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp < 0x80) out.push(cp);
      else {
        const sjis = sjisHexForChar(ch);
        if (sjis === null) throw new Error(`ECI 20 (Shift-JIS) 不支持字符: ${ch}`);
        out.push((sjis >> 8) & 0xff, sjis & 0xff);
      }
    }
    return out;
  }
  if (eci !== undefined && eci !== 26 && eci >= 0 && eci <= 255) {
    const out: number[] = [];
    for (const ch of s) {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp <= 0xff) out.push(cp);
      else throw new Error(`ECI ${eci} 仅支持单字节 Latin 字符，请改用 ECI 26 (UTF-8)`);
    }
    return out;
  }
  return [...new TextEncoder().encode(s)];
}

/** Encodes one segment's payload bits (without mode indicator / char count). */
function encodePayloadBits(mode: Exclude<QrCustomMode, "auto">, s: string, eci?: number): z.BitArray {
  const bits = new z.BitArray();
  if (mode === "numeric") {
    for (let i = 0; i < s.length; i += 3) {
      const rem = s.slice(i, i + 3);
      if (rem.length === 3) appendBits(bits, parseInt(rem, 10), 10);
      else if (rem.length === 2) appendBits(bits, parseInt(rem, 10), 7);
      else appendBits(bits, parseInt(rem, 10), 4);
    }
  } else if (mode === "alphanumeric") {
    for (let i = 0; i < s.length; i += 2) {
      const a = ALNUM_INDEX[s.charAt(i)] ?? -1;
      if (s[i + 1] !== undefined) {
        appendBits(bits, a * 45 + (ALNUM_INDEX[s[i + 1] ?? ""] ?? 0), 11);
      } else {
        appendBits(bits, a, 6);
      }
    }
  } else if (mode === "kanji") {
    for (const ch of s) {
      const sjis = sjisHexForChar(ch);
      if (sjis === null) throw new Error(`Kanji 模式仅支持 JIS X 0208 汉字: ${ch}`);
      const sub = sjis < 0xa000 ? sjis - 0x8140 : sjis - 0xc140;
      const val = (Math.floor(sub / 256) * 0xc0) + (sub & 0xff);
      appendBits(bits, val, 13);
    }
  } else {
    const bytes = byteValuesForText(s, eci);
    for (const b of bytes) appendBits(bits, b, 8);
  }
  return bits;
}

export function resolveQrAutoMode(s: string): Exclude<QrCustomMode, "auto"> {
  if (isNumericText(s)) return "numeric";
  if (isAlnumText(s)) return "alphanumeric";
  if (isAllKanji(s) && s.length >= 2) return "kanji";
  return "byte";
}

interface BuiltData {
  mode: Exclude<QrCustomMode, "auto">;
  prefixBits: z.BitArray;
  charCount: number;
  payloadBits: z.BitArray;
  totalHeaderBits: number;
}

function buildDataPlan(input: QrCustomEncodeInput, versionNum: number): BuiltData {
  const ver = z.QRCodeVersion.getVersionForNumber(versionNum);
  const mode = input.mode && input.mode !== "auto" ? input.mode : resolveQrAutoMode(input.content);
  if (mode === "numeric" && !isNumericText(input.content)) throw new Error("强制数字模式要求内容全部为 0–9 数字");
  if (mode === "alphanumeric" && !isAlnumText(input.content)) throw new Error("强制字母数字模式仅支持 0–9、A–Z 与空格 $%*+-./:");

  const prefix = new z.BitArray();
  if (input.structuredAppend) {
    const sa = input.structuredAppend;
    if (sa.index < 0 || sa.index > 15 || sa.total < 1 || sa.total > 16 || sa.index >= sa.total) {
      throw new Error("QR 结构化追加序号/总数超出 1–16 范围");
    }
    appendBits(prefix, z.QRCodeMode.STRUCTURED_APPEND.getBits(), 4);
    appendBits(prefix, sa.index, 4);
    appendBits(prefix, sa.total - 1, 4);
    appendBits(prefix, sa.parity & 0xff, 8);
  }
  if (input.fnc1First) appendBits(prefix, z.QRCodeMode.FNC1_FIRST_POSITION.getBits(), 4);
  if (input.eci !== undefined) {
    if (!Number.isInteger(input.eci) || input.eci < 0 || input.eci > 127) {
      throw new Error("QR ECI 目前支持 0–127 设计符（UTF-8=26, Shift-JIS=20, Latin-1=3）");
    }
    appendBits(prefix, z.QRCodeMode.ECI.getBits(), 4);
    appendBits(prefix, input.eci, 8);
  }
  if (input.fnc1Second) appendBits(prefix, z.QRCodeMode.FNC1_SECOND_POSITION.getBits(), 4);

  const mObj = modeObj(mode);
  const countBits = mObj.getCharacterCountBits(ver);
  const payload = encodePayloadBits(mode, input.content, input.eci);
  const charCount = mode === "byte" ? byteValuesForText(input.content, input.eci).length : [...input.content].length;
  if (charCount >= 1 << countBits) {
    throw new Error(`字符计数超出 v${versionNum} 该模式上限`);
  }
  return {
    mode,
    prefixBits: prefix,
    charCount,
    payloadBits: payload,
    totalHeaderBits: 4 + countBits + prefix.getSize(),
  };
}

function dataCodewordsForEc(versionNum: number, ecLevel: QrCustomEcLevel): number {
  const ver = z.QRCodeVersion.getVersionForNumber(versionNum);
  const ecb = ver.getECBlocksForLevel(ecObj(ecLevel));
  let sum = 0;
  for (const b of ecb.getECBlocks()) sum += b.getDataCodewords() * b.getCount();
  return sum;
}

export function qrVersionCapacityBits(version: number, ecLevel: QrCustomEcLevel): number {
  return dataCodewordsForEc(version, ecLevel) * 8;
}

/** Computes required data bits (including mode/count/ECI/SA/FNC1 headers) for version/mode. */
export function qrRequiredDataBits(input: QrCustomEncodeInput, version: number): { bits: number; mode: Exclude<QrCustomMode, "auto"> } {
  const plan = buildDataPlan(input, version);
  return { bits: plan.totalHeaderBits + plan.payloadBits.getSize(), mode: plan.mode };
}

function interleavedCodewords(dataBits: z.BitArray, versionNum: number, ecLevel: QrCustomEcLevel): number[] {
  const totalData = dataCodewordsForEc(versionNum, ecLevel);
  const dataBytes: number[] = [];
  for (let i = 0; i < dataBits.getSize(); i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) if (dataBits.get(i + j)) b |= 1 << (7 - j);
    dataBytes.push(b);
  }
  if (dataBytes.length !== totalData) throw new Error("内部错误: 数据码字长度不匹配");

  const ver = z.QRCodeVersion.getVersionForNumber(versionNum);
  const ecb = ver.getECBlocksForLevel(ecObj(ecLevel));
  const ecLen = ecb.getECCodewordsPerBlock();
  const blocks: { data: number[]; ec: number[] }[] = [];
  const encoder = new z.ReedSolomonEncoder(z.GenericGF.QR_CODE_FIELD_256);
  let cursor = 0;
  for (const group of ecb.getECBlocks()) {
    for (let g = 0; g < group.getCount(); g++) {
      const dl = group.getDataCodewords();
      const slice = dataBytes.slice(cursor, cursor + dl);
      cursor += dl;
      const buf = new Int32Array(dl + ecLen);
      buf.set(slice, 0);
      encoder.encode(buf, ecLen);
      blocks.push({ data: slice, ec: Array.from(buf.subarray(dl)) });
    }
  }
  const out: number[] = [];
  const maxDl = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxDl; i++) {
    for (const blk of blocks) if (i < blk.data.length) out.push(blk.data[i] ?? 0);
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of blocks) out.push(blk.ec[i] ?? 0);
  }
  return out;
}

function pickBestMask(finalBits: z.BitArray, ecLevel: QrCustomEcLevel, ver: z.QRCodeVersion, dim: number, preferred?: number): number {
  if (preferred !== undefined && preferred >= 0 && preferred <= 7) return preferred;
  let bestMask = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = new z.QRCodeByteMatrix(dim, dim);
    z.QRCodeMatrixUtil.buildMatrix(finalBits, ecObj(ecLevel), ver, mask, m);
    const penalty =
      z.QRCodeMaskUtil.applyMaskPenaltyRule1(m) +
      z.QRCodeMaskUtil.applyMaskPenaltyRule2(m) +
      z.QRCodeMaskUtil.applyMaskPenaltyRule3(m) +
      z.QRCodeMaskUtil.applyMaskPenaltyRule4(m);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
    }
  }
  return bestMask;
}

/** Default parity for structured append: XOR of the payload's 8-bit code units (commonly XOR of bytes). */
export function qrSaParity(content: string): number {
  let p = 0;
  for (const b of new TextEncoder().encode(content)) p ^= b;
  return p;
}

export function encodeCustomQr(input: QrCustomEncodeInput): QrCustomEncodeResult {
  const content = input.content ?? "";
  const ecLevel = input.ecLevel ?? "M";
  if (!content.length && !input.structuredAppend) throw new Error("QR 内容为空");

  const planFor = (v: number) => {
    const plan = buildDataPlan({ ...input, content }, v);
    return { plan, bits: plan.totalHeaderBits + plan.payloadBits.getSize() };
  };

  let version = input.version;
  if (version !== undefined) {
    if (!Number.isInteger(version) || version < 1 || version > 40) throw new Error("QR 锁定版本须在 1–40 之间");
    const cap = qrVersionCapacityBits(version, ecLevel);
    const { bits } = planFor(version);
    if (bits > cap) throw new Error(`内容超出锁定版本 v${version}（${ecLevel} 级纠错）容量：需 ${bits} 位，容量 ${cap} 位`);
  } else {
    for (let v = 1; v <= 40; v++) {
      try {
        const { bits } = planFor(v);
        if (bits <= qrVersionCapacityBits(v, ecLevel)) {
          version = v;
          break;
        }
      } catch {
        // Invalid mode for this input — surfaced after loop if no version fits.
      }
    }
    if (version === undefined) throw new Error("内容超出 QR 最大版本 (v40) 容量");
  }

  const { plan } = planFor(version);
  const ver = z.QRCodeVersion.getVersionForNumber(version);
  const totalBits = qrVersionCapacityBits(version, ecLevel);
  const all = new z.BitArray();
  for (let i = 0; i < plan.prefixBits.getSize(); i++) all.appendBit(plan.prefixBits.get(i));
  appendBits(all, modeObj(plan.mode).getBits(), 4);
  appendBits(all, plan.charCount, plan.mode === "byte" ? byteCharCountBits(ver) : modeObj(plan.mode).getCharacterCountBits(ver));
  for (let i = 0; i < plan.payloadBits.getSize(); i++) all.appendBit(plan.payloadBits.get(i));

  // Terminator (up to 4 zeros) + byte alignment + alternating 0xEC / 0x11 pad codewords.
  const term = Math.min(4, totalBits - all.getSize());
  for (let i = 0; i < term; i++) all.appendBit(false);
  while (all.getSize() % 8 !== 0 && all.getSize() < totalBits) all.appendBit(false);
  let pad = true;
  while (all.getSize() < totalBits) {
    appendBits(all, pad ? 0xec : 0x11, 8);
    pad = !pad;
  }

  const finalBytes = interleavedCodewords(all, version, ecLevel);
  const finalBits = new z.BitArray();
  for (const byte of finalBytes) appendBits(finalBits, byte, 8);

  const dim = ver.getDimensionForVersion();
  const mask = pickBestMask(finalBits, ecLevel, ver, dim, input.mask);
  const mat = new z.QRCodeByteMatrix(dim, dim);
  z.QRCodeMatrixUtil.buildMatrix(finalBits, ecObj(ecLevel), ver, mask, mat);
  const matrix: boolean[][] = [];
  for (let y = 0; y < dim; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < dim; x++) row.push(mat.get(x, y) !== 0);
    matrix.push(row);
  }
  return { matrix, version, mask, mode: plan.mode };
}

function byteCharCountBits(ver: z.QRCodeVersion): number {
  return z.QRCodeMode.BYTE.getCharacterCountBits(ver);
}
