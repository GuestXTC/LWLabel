/**
 * Long-tail symbologies the ZPL firmware cannot emit natively (Telepen,
 * Code 16K, Pharmacode, Deutsche Post Identcode/Leitcode, USPS IMb, RM4SCC,
 * Australia Post, Japan Post, Micro QR, Han Xin, DotCode).
 *
 * They are encoded with bwip-js into a 1-bit dot raster at the object's exact
 * dot size, previewed from that same raster and emitted as ^GFA, so the canvas
 * and the printer share one source of truth and no host font/encoder is needed.
 */
import bwipjs from "bwip-js/browser";
import { gfaFromRaster, type MonoRaster } from "./imageToZpl";

export type LongTailSymbology =
  | "telepen"
  | "telepenNumeric"
  | "code16k"
  | "pharmacode"
  | "pharmacode2"
  | "identcode"
  | "leitcode"
  | "imb"
  | "rm4scc"
  | "auspost"
  | "japanpost"
  | "microqrcode"
  | "hanxin"
  | "dotcode";

export interface LongTailSpec {
  bcid: string;
  label: string;
  icon: string;
  group: "legacy" | "code-2d";
  kind: "1d" | "2d";
  placeholder: string;
  /** Character-class body (no brackets) for the content editor. */
  charset: string;
  maxLength?: number;
  validLengths?: readonly number[];
  defaultWidth: number;
  defaultHeight: number;
  hint?: string;
}

export const LONG_TAIL_SPECS: Record<LongTailSymbology, LongTailSpec> = {
  telepen: {
    bcid: "telepen",
    label: "Telepen",
    icon: "TPL",
    group: "legacy",
    kind: "1d",
    placeholder: "ABC123",
    charset: "\\x20-\\x7E",
    defaultWidth: 240,
    defaultHeight: 80,
  },
  telepenNumeric: {
    bcid: "telepennumeric",
    label: "Telepen Numeric",
    icon: "TPN",
    group: "legacy",
    kind: "1d",
    placeholder: "123456",
    charset: "0-9",
    maxLength: 30,
    defaultWidth: 200,
    defaultHeight: 80,
  },
  code16k: {
    bcid: "code16k",
    label: "Code 16K",
    icon: "16K",
    group: "legacy",
    kind: "2d",
    placeholder: "ABC123",
    charset: "\\x20-\\x7E",
    defaultWidth: 160,
    defaultHeight: 60,
  },
  pharmacode: {
    bcid: "pharmacode",
    label: "Pharmacode",
    icon: "PH",
    group: "legacy",
    kind: "1d",
    placeholder: "1234",
    charset: "0-9",
    hint: "1–131070",
    defaultWidth: 120,
    defaultHeight: 80,
  },
  pharmacode2: {
    bcid: "pharmacode2",
    label: "Pharmacode Two-Track",
    icon: "PH2",
    group: "legacy",
    kind: "1d",
    placeholder: "12345",
    charset: "0-9",
    hint: "1–131070",
    defaultWidth: 120,
    defaultHeight: 60,
  },
  identcode: {
    bcid: "identcode",
    label: "Deutsche Post Identcode",
    icon: "IDC",
    group: "legacy",
    kind: "1d",
    placeholder: "12345678901",
    charset: "0-9",
    validLengths: [11, 12],
    defaultWidth: 280,
    defaultHeight: 80,
  },
  leitcode: {
    bcid: "leitcode",
    label: "Deutsche Post Leitcode",
    icon: "LTC",
    group: "legacy",
    kind: "1d",
    placeholder: "1234567890123",
    charset: "0-9",
    validLengths: [13, 14],
    defaultWidth: 300,
    defaultHeight: 80,
  },
  imb: {
    bcid: "onecode",
    label: "USPS Intelligent Mail (IMb)",
    icon: "IMb",
    group: "legacy",
    kind: "1d",
    placeholder: "01234567094987654321",
    charset: "0-9",
    validLengths: [20, 25, 29, 31],
    defaultWidth: 360,
    defaultHeight: 60,
  },
  rm4scc: {
    bcid: "royalmail",
    label: "Royal Mail RM4SCC",
    icon: "RM4",
    group: "legacy",
    kind: "1d",
    placeholder: "SN34RD1A",
    charset: "0-9A-Za-z",
    maxLength: 20,
    defaultWidth: 280,
    defaultHeight: 60,
  },
  auspost: {
    bcid: "auspost",
    label: "Australia Post 4-State",
    icon: "AUS",
    group: "legacy",
    kind: "1d",
    placeholder: "5956439111ABA 9",
    charset: "0-9A-Za-z ",
    defaultWidth: 320,
    defaultHeight: 60,
  },
  japanpost: {
    bcid: "japanpost",
    label: "Japan Post 4-State",
    icon: "JP",
    group: "legacy",
    kind: "1d",
    placeholder: "1234567",
    charset: "0-9A-Za-z-",
    defaultWidth: 360,
    defaultHeight: 60,
  },
  microqrcode: {
    bcid: "microqrcode",
    label: "Micro QR Code",
    icon: "mQR",
    group: "code-2d",
    kind: "2d",
    placeholder: "12345",
    charset: "\\x20-\\x7E",
    defaultWidth: 120,
    defaultHeight: 120,
  },
  hanxin: {
    bcid: "hanxin",
    label: "Han Xin Code",
    icon: "HX",
    group: "code-2d",
    kind: "2d",
    placeholder: "汉信码",
    charset: "\\x20-\\x7E",
    defaultWidth: 160,
    defaultHeight: 160,
  },
  dotcode: {
    bcid: "dotcode",
    label: "DotCode",
    icon: "DC",
    group: "code-2d",
    kind: "2d",
    placeholder: "ABC123",
    charset: "\\x20-\\x7E",
    defaultWidth: 140,
    defaultHeight: 100,
  },
};

export const LONG_TAIL_SYMBOLOGIES = Object.keys(LONG_TAIL_SPECS) as LongTailSymbology[];

export function isLongTailSymbology(value: string): value is LongTailSymbology {
  return Object.prototype.hasOwnProperty.call(LONG_TAIL_SPECS, value);
}

export function longTailContentSpec(symbology: LongTailSymbology) {
  const spec = LONG_TAIL_SPECS[symbology];
  return {
    charset: spec.charset,
    ...(spec.maxLength ? { maxLength: spec.maxLength } : {}),
    ...(spec.validLengths ? { validLengths: spec.validLengths } : {}),
  };
}

interface RawEntry {
  sbs?: number[];
  bhs?: number[];
  pixs?: number[] | Uint8Array;
  pixx?: number;
  pixy?: number;
}

function packRaster(widthDots: number, heightDots: number, plot: (set: (x: number, y: number) => void) => void): MonoRaster {
  const w = Math.max(1, Math.round(widthDots));
  const h = Math.max(1, Math.round(heightDots));
  const paddedWidth = Math.ceil(w / 8) * 8;
  const bytesPerRow = paddedWidth / 8;
  const bytes = new Uint8Array(bytesPerRow * h);
  const set = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const index = y * bytesPerRow + (x >> 3);
    bytes[index] = (bytes[index] ?? 0) | (0x80 >> (x & 7));
  };
  plot(set);
  return { bytes, bytesPerRow, paddedWidth, widthDots: w, heightDots: h };
}

/** Encode a long-tail symbol into a packed 1-bit raster at the exact dot box. */
export function longTailMatrix(
  symbology: LongTailSymbology,
  content: string,
  widthDots: number,
  heightDots: number,
): MonoRaster | null {
  const spec = LONG_TAIL_SPECS[symbology];
  if (!spec || content.trim() === "") return null;
  const w = Math.max(8, Math.round(widthDots));
  const h = Math.max(8, Math.round(heightDots));
  let raw: RawEntry[];
  try {
    raw = bwipjs.raw({ bcid: spec.bcid, text: content } as never) as unknown as RawEntry[];
  } catch {
    return null;
  }
  const sym = raw[0];
  if (!sym) return null;
  if (sym.pixs && sym.pixx && sym.pixy) {
    const pixx = sym.pixx;
    const pixy = sym.pixy;
    const module = Math.floor(Math.min(w / pixx, h / pixy));
    // A symbol that cannot take one dot per module would be clipped, not printed.
    if (module < 1) return null;
    return packRaster(w, h, (set) => {
      for (let y = 0; y < pixy; y++) {
        for (let x = 0; x < pixx; x++) {
          if (sym.pixs?.[y * pixx + x] !== 1) continue;
          for (let dy = 0; dy < module; dy++) {
            for (let dx = 0; dx < module; dx++) set(x * module + dx, y * module + dy);
          }
        }
      }
    });
  }
  const sbs = sym.sbs;
  if (!sbs || sbs.length === 0) return null;
  const total = sbs.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return null;
  // Linear modules need at least one dot each; squeezing below that drops bars.
  if (w < total) return null;
  const bhs = sym.bhs;
  const maxBh = bhs && bhs.length > 0 ? Math.max(...bhs.filter((v) => Number.isFinite(v)), 0) : 0;
  const sx = w / total;
  return packRaster(w, h, (set) => {
    let pos = 0;
    let barIndex = 0;
    for (let i = 0; i < sbs.length; i++) {
      const sw = Math.max(0, sbs[i] ?? 0);
      if (i % 2 === 0) {
        const x0 = Math.round(pos * sx);
        const x1 = Math.max(x0 + 1, Math.round((pos + sw) * sx));
        const ratio = maxBh > 0 && bhs?.[barIndex] !== undefined ? Math.min(1, Math.max(0.03, (bhs[barIndex] ?? 1) / maxBh)) : 1;
        const barH = Math.max(1, Math.round(h * ratio));
        const y0 = h - barH;
        for (let y = y0; y < h; y++) for (let x = x0; x < x1; x++) set(x, y);
        barIndex++;
      }
      pos += sw;
    }
  });
}

const gfaCache = new Map<string, string | null>();
const GFA_CACHE_LIMIT = 128;

/** ^GFA payload for a long-tail symbol at the given dot box (memoised). */
export function longTailGfa(symbology: LongTailSymbology, content: string, widthDots: number, heightDots: number): string | null {
  const w = Math.max(8, Math.round(widthDots));
  const h = Math.max(8, Math.round(heightDots));
  const key = `${symbology}|${w}x${h}|${content}`;
  const hit = gfaCache.get(key);
  if (hit !== undefined) return hit;
  const matrix = longTailMatrix(symbology, content, w, h);
  const gfa = matrix ? gfaFromRaster(matrix) : null;
  if (gfaCache.size >= GFA_CACHE_LIMIT) {
    const oldest = gfaCache.keys().next().value;
    if (oldest !== undefined) gfaCache.delete(oldest);
  }
  gfaCache.set(key, gfa);
  return gfa;
}

/** Why a long-tail symbol does not encode at the given box (null when valid). */
export function longTailEncodeIssue(symbology: LongTailSymbology, content: string, widthDots: number, heightDots: number): string | null {
  if (content.trim() === "") return "content is empty";
  try {
    const raw = bwipjs.raw({ bcid: LONG_TAIL_SPECS[symbology].bcid, text: content } as never) as unknown as RawEntry[];
    if (!raw?.[0]) return "encoder returned no symbol";
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    return rawMessage.replace(/^bwip-js:\s*/i, "").replace(/^bwipp\.[^:]+:\s*/i, "");
  }
  if (longTailMatrix(symbology, content, widthDots, heightDots) === null) return "symbol does not fit";
  return null;
}

export function clearLongTailCache(): void {
  gfaCache.clear();
}