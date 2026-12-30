/**
 * Pure TypeScript raster pipeline for advanced barcode options (domains 5/6).
 * Produces one headless 1-bit `MonoRaster` shared by ^GFA ZPL and the Konva
 * canvas, with rotation baked into the bitmap so both share the exact same
 * top-left anchor and footprint. All settings are opt-in; callers fall back
 * to native ZPL when this returns null.
 */
import bwipjs from "bwip-js/browser";
import { buildForcedCode128 } from './code128Manual';
import { gfaFromRaster, type MonoRaster } from "./imageToZpl";
import { LONG_TAIL_SPECS, type LongTailSymbology } from "./longTailBarcodes";
import { buildGs1Composite } from "./gs1Industry";
import { encodeCustomQr, qrSaParity } from "./qrCustomEncoder";
import {
  barcodeBcidForType,
  findPharmacodeValueForBarCount,
  hasCustomQrOptions,
  overlayQrLogo,
  parseQrLogoBitmap,
  resolveCheckDigitFlags,
  toDataBarBwipText,
  buildPdf417MacroRaw,
  buildMicroPdfMacroRaw,
  type BarcodeAdvancedProps,
} from "./barcodeAdvanced";

const GS1_DATABAR_BCIDS = [
  "databaromni", "databaromni", "databartruncated", "databarstacked", "databarstackedomni",
  "databarlimited", "databarexpanded", "databarexpandedstacked",
];

const MICRO_PDF_MODE_DIMS: readonly [number, number][] = [
  [1, 11], [1, 14], [1, 17], [1, 20], [1, 24], [1, 28], [2, 8], [2, 11], [2, 14], [2, 17], [2, 20], [2, 23], [2, 26],
  [3, 6], [3, 8], [3, 10], [3, 12], [3, 15], [3, 20], [3, 26], [3, 32], [3, 38], [3, 44], [4, 6], [4, 8], [4, 10], [4, 12],
  [4, 15], [4, 20], [4, 26], [4, 32], [4, 38], [4, 44], [4, 4],
];

const LONG_TAIL_SET = new Set<string>(Object.keys(LONG_TAIL_SPECS));
const ONE_D_TYPES = new Set([
  "code128", "gs1_128", "code39", "logmars", "code93", "codabar", "code11", "msi", "interleaved2of5",
  "industrial2of5", "standard2of5", "ean13", "ean8", "upca", "upce", "gs1databar", "plessey",
  "pharmacode", "pharmacode2", "telepen", "telepenNumeric", "identcode", "leitcode", "imb", "rm4scc",
  "auspost", "japanpost", "upcEanExtension", "itf14",
]);

export interface AdvancedBarcodeRenderInput {
  type: string;
  content: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: BarcodeAdvancedProps & Record<string, any>;
  dpmm?: number;
  /** Long-tail symbology key when type === 'rasterBarcode' (or long-tail type itself). */
  longTailSymbology?: string;
}

export interface AdvancedBarcodeBox {
  widthDots: number;
  heightDots: number;
  raster: MonoRaster;
  /** Upright bar area height (before quiet zones), useful for HRI placement. */
  barHeightDots: number;
  showHri: boolean;
  hriText: string;
  hriFontHeight: number;
  hriFontWidth: number;
  hriFontId: string;
  /** HRI top-left in rotated box coordinates (dots). */
  hriBoxX: number;
  hriBoxY: number;
  symbolCols: number;
  symbolRows: number;
  inkColor: string;
  bgColor: string;
}

/** Minimal integer pixel surface — headless-safe, deterministic. */
class DotGrid {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  constructor(w: number, h: number) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.data = new Uint8Array(this.w * this.h);
  }
  set(x: number, y: number) {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < this.w && yi < this.h) this.data[yi * this.w + xi] = 1;
  }
  fillRect(x: number, y: number, w: number, h: number) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.data[yy * this.w + xx] = 1;
  }
  strokeFrame(x: number, y: number, w: number, h: number, t: number) {
    this.fillRect(x, y, w, t);
    this.fillRect(x, y + h - t, w, t);
    this.fillRect(x, y, t, h);
    this.fillRect(x + w - t, y, t, h);
  }
  toMatrix(): boolean[][] {
    const out: boolean[][] = [];
    for (let y = 0; y < this.h; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < this.w; x++) row.push(this.data[y * this.w + x] === 1);
      out.push(row);
    }
    return out;
  }
}

function rotateGrid(m: boolean[][], rot: string): boolean[][] {
  const r = (rot || "N").toUpperCase();
  if (r === "N") return m;
  const h = m.length, w = h ? (m[0]?.length ?? 0) : 0;
  const out: boolean[][] = Array.from({ length: r === "I" ? h : w }, () => new Array<boolean>(r === "I" ? w : h).fill(false));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m[y]?.[x]) continue;
      if (r === "R") { const row = out[x]; if (row) row[h - 1 - y] = true; }
      else if (r === "I") { const row = out[h - 1 - y]; if (row) row[w - 1 - x] = true; }
      else if (r === "B") { const row = out[w - 1 - x]; if (row) row[y] = true; }
    }
  }
  return out;
}

function matrixToRaster(m: boolean[][]): { raster: MonoRaster; grid: boolean[][] } {
  const h = m.length || 1;
  const w = m[0]?.length || 1;
  const bytesPerRow = Math.ceil(w / 8);
  const bytes = new Uint8Array(bytesPerRow * h);
  for (let y = 0; y < h; y++) {
    const row = m[y] ?? [];
    for (let x = 0; x < w; x++) {
      if (row[x]) { const bi = y * bytesPerRow + (x >> 3); bytes[bi] = (bytes[bi] ?? 0) | (0x80 >> (x & 7)); }
    }
  }
  return { raster: { bytes, bytesPerRow, paddedWidth: bytesPerRow * 8, widthDots: w, heightDots: h }, grid: m };
}

interface RawSym {
  sbs?: number[];
  bhs?: number[];
  pixs?: number[] | Uint8Array;
  pixx?: number;
  pixy?: number;
}

function rawOne(opts: Record<string, unknown>): RawSym {
  const raw = bwipjs.raw(opts as never) as unknown;
  if (Array.isArray(raw)) return (raw[0] ?? {}) as RawSym;
  return (raw ?? {}) as RawSym;
}

function bitmapToMatrix(s: RawSym): boolean[][] | null {
  if (!s.pixs || !s.pixx || !s.pixy) return null;
  const out: boolean[][] = [];
  for (let y = 0; y < s.pixy; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < s.pixx; x++) row.push(s.pixs[y * s.pixx + x] === 1);
    out.push(row);
  }
  return out;
}

/** Scale an arbitrary module pixel matrix into an integer dot grid by nearest-centre sampling (never drops modules). */
function drawScaledBitmap(dst: DotGrid, src: boolean[][], ox: number, oy: number, targetW: number, targetH: number) {
  const sh = src.length, sw = sh ? (src[0]?.length ?? 0) : 0;
  if (!sw || !sh) return;
  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / targetH));
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / targetW));
      if (src[sy]?.[sx]) dst.set(ox + x, oy + y);
    }
  }
}

function drawQuietMark(dst: DotGrid, x: number, y: number, kind: "<" | ">" ) {
  // Crisp 7x7 chevron mark for quiet-zone visual boundaries.
  const s = kind === "<" ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    dst.fillRect(x + s * i, y - 3 + i, 2, 2);
    dst.fillRect(x + s * i, y + 1 - i + 2, 2, 2);
  }
}

function rotateOffset(dx: number, dy: number, w: number, h: number, rot: string): { x: number; y: number } {
  switch ((rot || "N").toUpperCase()) {
    case "R": return { x: h - dy, y: dx };
    case "I": return { x: w - dx, y: h - dy };
    case "B": return { x: dy, y: w - dx };
    default: return { x: dx, y: dy };
  }
}

function cleanHriText(type: string, content: string): string {
  let t = content.replaceAll("\u001d", " ").replaceAll("\u0004", "");
  if (type === "gs1databar" && t.startsWith("(01)")) t = t.replace(/\(01\)/g, "(01)");
  return t;
}

/** Build the advanced raster + HRI layout, or null when the content cannot encode. */
export function buildAdvancedBarcodeBox(input: AdvancedBarcodeRenderInput): AdvancedBarcodeBox | null {
  const p = input.props;
  const rawContent = input.content ?? "";
  if (!rawContent.trim()) return null;
  const rot = String(p.rotation ?? "N");
  void input.dpmm;
  const inkColor = (p.barcodeInkColor && p.barcodeInkColor.trim()) || "#000000";
  const bgColor = (p.barcodeBgColor && p.barcodeBgColor.trim()) || "#ffffff";
  const mw1d = Math.max(1, Math.round(Number(p.moduleWidth ?? 3)));
  const qzMod = Math.max(0, Math.round(p.quietZoneModules ?? 0));
  const bearerB = Math.max(0, Math.round(p.bearerBarWidth ?? 0));
  const bearerMargin = bearerB > 0 ? bearerB + Math.max(2, Math.round(bearerB * 0.5)) : 0;
  const qzExtra = p.quietZoneIndicator ? 14 : 0;

  try {
    if (p.gs1Composite === true) {
      const pipeIdx = rawContent.indexOf("|");
      const linear = (pipeIdx >= 0 ? rawContent.slice(0, pipeIdx) : rawContent).trim();
      const inlineCc = pipeIdx >= 0 ? rawContent.slice(pipeIdx + 1).trim() : "";
      const cc = (inlineCc || p.ccText || "(90)12345").trim();
      const built = buildGs1Composite({
        profile: p.gs1CompositeProfile ?? "gs1-128",
        linear,
        composite: cc,
      });
      if (!built.ok || !built.bwipBcid || !built.bwipText) return null;
      const s = rawOne({ bcid: built.bwipBcid, text: built.bwipText });
      const m = bitmapToMatrix(s);
      if (!m || !s.pixx || !s.pixy) return null;
      const pitch = Math.max(1, Math.round(Number(p.magnification ?? p.moduleWidth ?? 3)));
      const symW = Math.max(s.pixx * pitch, Math.round((s.pixx * pitch) / 2) * 2);
      const symH = Math.max(s.pixy * pitch, Math.round((s.pixy * pitch) / 2) * 2);
      const boxW = Math.max(8, Math.round(Number(p.width ?? symW + 24)));
      const boxH = Math.max(8, Math.round(Number(p.height ?? symH + 24)));
      const dst = new DotGrid(Math.max(boxW, symW + 16), Math.max(boxH, symH + 16));
      drawScaledBitmap(dst, m, 8, 8, symW, symH);
      return finishBox(input, p, dst, "N", inkColor, bgColor, {
        symbolCols: s.pixx, symbolRows: s.pixy, barHeightDots: symH, showHri: false, hriText: "", fh: 20, fw: 12, hriTop: 0, hriLeft: 0,
      });
    }
    let dst: DotGrid;
    let symbolCols = 0;
    let symbolRows = 0;
    let barHeightDots = 0;
    let showHri = false;
    let hriText = "";
    let hriTop = 0;
    let hriLeft = 0;

    const isLongTail = input.type === "rasterBarcode" || LONG_TAIL_SET.has(input.type);
    const ltKey = (input.longTailSymbology ?? (input.type === "rasterBarcode" ? String(p.symbology ?? "telepen") : input.type)) as LongTailSymbology;
    const is1d = input.type === "gs1databar"
      ? (typeof p.symbology === "number" ? p.symbology <= 6 && p.symbology !== 3 ? true : p.symbology !== 7 : true)
      : input.type === "rasterBarcode" || isLongTail
        ? (LONG_TAIL_SPECS[ltKey]?.kind !== "2d")
        : ONE_D_TYPES.has(input.type) && !["pdf417", "micropdf417", "datamatrix", "qrcode", "aztec", "dotcode", "microqrcode", "hanxin", "maxicode", "code16k", "code49", "codablock"].includes(input.type);

    const checkFlags = resolveCheckDigitFlags(p.checkDigitMode, Boolean(p.checkDigit ?? true));

    if (input.type === "qrcode") {
      // Standard QR via custom engine (version lock / mode / ECI / FNC1 / SA / logo) or plain module raster.
      const ec = ((p.errorCorrection as string) || "M").toUpperCase();
      let modules: boolean[][];
      if (hasCustomQrOptions(p)) {
        const custom = encodeCustomQr({
          content: rawContent,
          ecLevel: (ec === "L" || ec === "M" || ec === "Q" || ec === "H" ? ec : "M"),
          version: p.qrVersion && p.qrVersion > 0 ? p.qrVersion : undefined,
          mode: p.qrEncodingMode,
          eci: p.eciNumber,
          fnc1First: p.qrFnc1First,
          fnc1Second: p.qrFnc1Second,
          structuredAppend: p.qrSaEnabled
            ? { index: p.qrSaIndex ?? 0, total: Math.max(1, p.qrSaTotal ?? 1), parity: p.qrSaParity ?? qrSaParity(rawContent) }
            : undefined,
          mask: typeof p.mask === "number" && p.mask >= 0 && p.mask <= 7 ? p.mask : undefined,
        });
        modules = custom.matrix;
      } else {
        const text = p.eciNumber !== undefined || p.qrFnc1First || p.qrFnc1Second
          ? `${p.qrFnc1First ? "^FNC1" : ""}${p.eciNumber !== undefined ? `^ECI${String(p.eciNumber).padStart(6, "0")}` : ""}${p.qrFnc1Second ? "^FNC1" : ""}${rawContent}`
          : rawContent;
        const opts: Record<string, unknown> = { bcid: "qrcode", text, parse: true, parsefnc: true, eclevel: ec.toLowerCase() };
        if (p.qrVersion && p.qrVersion > 0) opts.version = p.qrVersion;
        if (typeof p.mask === "number" && p.mask >= 0 && p.mask <= 7) opts.mask = p.mask + 1;
        const s = rawOne(opts);
        const m = bitmapToMatrix(s);
        if (!m) return null;
        modules = m;
      }
      symbolCols = modules[0]?.length ?? 0;
      symbolRows = modules.length;
      const pitch = Math.max(1, Math.round(Number(p.magnification ?? p.dimension ?? 3)));
      const logoGrid = parseQrLogoBitmap(p.qrLogoBitmap);
      const sizePct = p.qrLogoSizePercent ?? (logoGrid ? 18 : 0);
      const withLogo = logoGrid ? overlayQrLogo(modules, logoGrid, sizePct) : modules;
      const symW = symbolCols * pitch;
      const symH = symbolRows * pitch;
      const qz = qzMod > 0 ? qzMod * pitch : 0;
      const left = qz + (p.quietZoneLeft ?? 0) + qzExtra;
      const right = qz + (p.quietZoneRight ?? 0) + qzExtra;
      const top = qz + (p.quietZoneTop ?? 0) + qzExtra;
      const bottom = qz + (p.quietZoneBottom ?? 0) + qzExtra;
      dst = new DotGrid(left + symW + right, top + symH + bottom);
      drawScaledBitmap(dst, withLogo, left, top, symW, symH);
      if (p.quietZoneIndicator) {
        drawQuietMark(dst, 5, Math.round(dst.h / 2), "<");
        drawQuietMark(dst, dst.w - 7, Math.round(dst.h / 2), ">");
      }
      barHeightDots = symH;
      void bearerMargin;
    } else if (is1d) {
      // 1D linear symbol through bwip sbs (exact narrow/wide dot control).
      let bcid = barcodeBcidForType(input.type);
      if (input.type === "gs1databar") {
        const idx = Math.max(1, Math.min(7, Number(p.symbology ?? 1)));
        bcid = GS1_DATABAR_BCIDS[idx] ?? "databaromni";
      } else if (input.type === "aztec") bcid = "azteccode";
      if (isLongTail && LONG_TAIL_SPECS[ltKey]) bcid = LONG_TAIL_SPECS[ltKey].bcid;
      let content = input.type === "gs1databar" || bcid.startsWith("databar") ? toDataBarBwipText(rawContent) : rawContent;
      if (input.type === "pharmacode" && p.pharmacodeBarCount) {
        const found = findPharmacodeValueForBarCount(p.pharmacodeBarCount);
        if (found) content = found.value;
      }
      if (input.type === "itf14") content = content.slice(0, 14);

      const opts: Record<string, unknown> = { bcid, text: content, parse: true, parsefnc: true };
      if (input.type === "code128" && ((p.code128Subset && p.code128Subset !== "auto") || p.fncInsertCode)) {
        const forced = buildForcedCode128(content, (p.code128Subset && p.code128Subset !== "auto" ? p.code128Subset : "B"), p.fncInsertCode);
        if (forced) {
          opts.text = forced.bwipRaw;
          opts.raw = true;
          opts.parse = false;
          opts.parsefnc = false;
        }
      }
      const intrinsicCheck = ["ean13", "ean8", "upca", "upce"].includes(input.type);
      if (p.checkDigitMode && !intrinsicCheck) opts.includecheck = checkFlags.includeCheck;
      if (input.type === "interleaved2of5" && p.checkDigit === true && !p.checkDigitMode) opts.includecheck = true;
      if (p.databarLinkage === true && bcid.startsWith("databar")) opts.linkage = true;
      if (p.wideRatio && ["code39", "logmars", "interleaved2of5", "codabar", "rationalizedCodabar", "industrial2of5", "standard2of5", "iata2of5"].includes(bcid)) {
        // Narrow/wide run quantisation below uses wideRatio directly.
      }
      if (input.type === "dotcode") {
        opts.bcid = "dotcode";
        if (p.dotcodeMask !== undefined) opts.mask = Math.max(0, Math.min(3, p.dotcodeMask));
        if (p.dotcodeRatio !== undefined) opts.ratio = p.dotcodeRatio;
      }
      const s = rawOne(opts);
      if (!s.sbs || s.sbs.length === 0) return null;
      const positive = s.sbs.filter((n) => n > 0);
      const minSbs = Math.min(...positive);
      const narrowDots = mw1d;
      const wideRatio = p.wideRatio && p.wideRatio >= 2 && p.wideRatio <= 3 ? p.wideRatio : undefined;
      const runDots = s.sbs.map((sw) => {
        if (sw <= 0) return 0;
        if (wideRatio !== undefined) return sw > minSbs * 1.35 ? Math.round(narrowDots * wideRatio) : narrowDots;
        return Math.max(narrowDots, Math.round((sw / minSbs) * narrowDots));
      });
      const barsW = runDots.reduce((a, b) => a + b, 0);
      barHeightDots = Math.max(16, Math.round(Number(p.height ?? 80)));
      const bhs = s.bhs;
      const maxBh = bhs && bhs.length ? Math.max(...bhs.filter((v) => Number.isFinite(v)), 0) : 0;

      let addonSbs: number[] | null = null;
      let addonRunDots: number[] = [];
      const addonDigits = String(p.eanAddonDigits ?? "").replace(/\D/g, "");
      if (["ean13", "ean8", "upca"].includes(input.type) && (addonDigits.length === 2 || addonDigits.length === 5)) {
        try {
          const ar = rawOne({ bcid: addonDigits.length === 5 ? "ean5" : "ean2", text: addonDigits });
          if (ar.sbs && ar.sbs.length) {
            const aPos = ar.sbs.filter((n) => n > 0);
            const aMin = Math.min(...aPos);
            addonRunDots = ar.sbs.map((sw) => sw <= 0 ? 0 : Math.max(narrowDots, Math.round((sw / aMin) * narrowDots)));
            addonSbs = ar.sbs;
          }
        } catch { addonSbs = null; }
      }
      const addonGap = addonSbs ? Math.max(2, Math.round(p.eanAddonGapDots ?? narrowDots * 7)) : 0;
      const addonTotalW = addonRunDots.reduce((a, b) => a + b, 0);
      const guardMargin = bcid.startsWith("databar") ? Math.max(0, Math.round(p.databarGuardMarginDots ?? 0)) : 0;
      const qzL = (p.quietZoneLeft ?? 0) + qzMod * narrowDots + qzExtra;
      const qzR = (p.quietZoneRight ?? 0) + qzMod * narrowDots + qzExtra;
      const qzT = (p.quietZoneTop ?? 0) + qzMod * narrowDots + guardMargin;
      const qzB = (p.quietZoneBottom ?? 0) + qzMod * narrowDots + guardMargin;
      const totalSymW = barsW + bearerMargin * 2;

      showHri = Boolean(p.printInterpretation) || p.hriStandalone === true;
      const hriShowCheck = checkFlags.hriShowCheckDigit;
      hriText = cleanHriText(input.type, rawContent);
      if (!hriShowCheck && input.type === "itf14" && hriText.length === 14) hriText = hriText.slice(0, -1);
      const fh = Math.max(6, Math.round(Number(p.hriFontHeight ?? 20)));
      const fw = Math.max(1, Math.round(Number(p.hriFontWidth ?? Math.round(fh * 0.6))));
      const hriAreaH = showHri ? fh + 10 : 0;

      const left = qzL + bearerMargin;
      const right = qzR + bearerMargin;
      const top = qzT + bearerMargin;
      const bottom = qzB + bearerMargin;
      dst = new DotGrid(left + barsW + addonGap + addonTotalW + right, top + barHeightDots + bottom + hriAreaH);
      symbolCols = s.sbs.length;
      symbolRows = 1;
      let cx = left;
      let barIdx = 0;
      for (let i = 0; i < s.sbs.length; i++) {
        const rw = runDots[i] ?? 0;
        if (i % 2 === 0 && rw > 0) {
          const bhRatio = maxBh > 0 && bhs?.[barIdx] !== undefined ? Math.min(1, Math.max(0.03, (bhs[barIdx] ?? 1) / maxBh)) : 1;
          const bh = Math.max(1, Math.round(barHeightDots * bhRatio));
          const by = top + barHeightDots - bh;
          for (let y = by; y < top + barHeightDots; y++) dst.fillRect(cx, y, rw, 1);
          barIdx++;
        }
        cx += rw;
      }
      if (addonSbs && addonTotalW > 0) {
        let ax = left + barsW + addonGap;
        for (let i = 0; i < addonSbs.length; i++) {
          const rw = addonRunDots[i] ?? 0;
          if (i % 2 === 0 && rw > 0) dst.fillRect(ax, top, rw, barHeightDots);
          ax += rw;
        }
      }
      if (bcid.startsWith("databarstacked") || bcid === "databarexpandedstacked") {
        const sepH = Math.max(0, Math.round(p.databarSeparatorHeight ?? 0));
        if (sepH > 0) {
          const yMid = top + Math.floor(barHeightDots / 2) - Math.floor(sepH / 2);
          for (let y = yMid; y < yMid + sepH; y++) {
            for (let x = left - 2; x < left + barsW + 2; x++) {
              if (x >= 0 && x < dst.w && y >= 0 && y < dst.h) dst.data[y * dst.w + x] = 0;
            }
          }
        }
      }
      if (bearerB > 0) {
        dst.strokeFrame(left - bearerMargin + Math.floor((bearerMargin - bearerB) / 2), top - bearerMargin + Math.floor((bearerMargin - bearerB) / 2), barsW + bearerMargin * 2 - 2 * Math.floor((bearerMargin - bearerB) / 2), barHeightDots + bearerMargin * 2 - 2 * Math.floor((bearerMargin - bearerB) / 2), bearerB);
      }
      if (p.quietZoneIndicator) {
        drawQuietMark(dst, 4, top + Math.round(barHeightDots / 2), "<");
        drawQuietMark(dst, dst.w - 6, top + Math.round(barHeightDots / 2), ">");
      }
      hriTop = top + barHeightDots + 8;
      const estTextW = Math.round(hriText.length * fw * 0.65);
      const align = String(p.hriAlign ?? "center");
      hriLeft = align === "left" ? left : align === "right" ? left + barsW - estTextW : left + Math.round((barsW - estTextW) / 2);
      void totalSymW;
      // Store font metrics for box output via closure below.
      return finishBox(input, p, dst, rot, inkColor, bgColor, {
        symbolCols, symbolRows, barHeightDots, showHri, hriText, fh, fw, hriTop, hriLeft,
      });
    } else {
      // 2D stacked / matrix symbols via bwip (PDF417 Macro, MicroPDF version, Aztec, DataMatrix, DotCode, HanXin).
      const typeKey = input.type;
      let bcid = barcodeBcidForType(typeKey);
      if (typeKey === "aztec") bcid = "azteccode";
      if (isLongTail && LONG_TAIL_SPECS[ltKey]) bcid = LONG_TAIL_SPECS[ltKey].bcid;
      if (typeKey === "dotcode") bcid = "dotcode";
      if (typeKey === "microqrcode") bcid = "microqrcode";
      if (typeKey === "micropdf417") bcid = "micropdf417";

      const opts: Record<string, unknown> = { bcid, text: rawContent, parse: true, parsefnc: true };
      if (typeKey === "pdf417") {
        if (p.macroSaEnabled || (p.macroFileId && p.macroFileId.trim().length > 0)) {
          const m = buildPdf417MacroRaw({
            text: rawContent,
            fileId: p.macroFileId,
            segmentIndex: p.macroSaEnabled ? (p.macroSaIndex ?? 0) : 0,
            segmentTotal: p.macroSaEnabled ? (p.macroSaTotal ?? 1) : 1,
            lastSegment: p.macroSaEnabled ? (p.macroSaIndex ?? 0) === Math.max(1, p.macroSaTotal ?? 1) - 1 : true,
            securityLevel: typeof p.securityLevel === "number" ? p.securityLevel : 2,
          });
          Object.assign(opts, {
            text: m.rawText, raw: true, columns: m.columns, rows: m.rows, eclevel: m.eclevel, fixedeclevel: true, rowmult: 1, height: 10,
          });
        } else {
          if (typeof p.securityLevel === "number") opts.eclevel = Math.max(0, Math.min(8, p.securityLevel));
          if (p.columns && Number(p.columns) > 0) opts.columns = Math.min(30, Number(p.columns));
          opts.rowmult = 1;
          opts.height = 10;
          if (p.pdfAspectTarget && p.pdfAspectTarget > 0) {
            const target = p.pdfAspectTarget;
            const cols = Math.max(2, Math.min(12, Math.round(6 * Math.sqrt(target / 4))));
            opts.columns = cols;
            opts.rowmult = Math.max(1, Math.min(10, Math.round(cols / (target / 3))));
          }
        }
      } else if (typeKey === "micropdf417") {
        opts.rowmult = 1;
        if (p.macroFileId && p.macroFileId.trim().length > 0) {
          const m = buildMicroPdfMacroRaw({ text: rawContent, fileId: p.macroFileId });
          Object.assign(opts, { text: m.rawText, raw: true, columns: m.columns });
        } else if (p.microPdfVersion && /^\d+x\d+$/.test(p.microPdfVersion)) {
          const [r, c] = p.microPdfVersion.split("x").map(Number);
          opts.version = `${r}x${c}`;
          opts.columns = c;
          opts.rows = r;
        } else if (typeof p.mode === "number" && MICRO_PDF_MODE_DIMS[p.mode]) {
          const [c, r] = MICRO_PDF_MODE_DIMS[p.mode] ?? [2, 8];
          opts.columns = c;
          opts.rows = r;
        }
        opts.height = 10;
      } else if (typeKey === "datamatrix") {
        if (p.ecLevel && typeof p.ecLevel === "string") opts.format = p.ecLevel;
        if (p.shape === "square") opts.format = "square";
        if (p.shape === "rectangular") opts.format = "rectangular";
      } else if (typeKey === "aztec") {
        const el = Number(p.ecLevel ?? 0);
        if (el === 300) {
          opts.format = "rune";
        } else {
          if (el >= 101 && el <= 104) opts.format = "compact";
          else if (el >= 201 && el <= 232) { opts.format = "full"; opts.layers = el - 200; }
          else if (el >= 1 && el <= 99) { opts.eclevel = el; opts.format = "full"; }
          else opts.format = "full";
          if (p.aztecLayers && Number(p.aztecLayers) > 0 && opts.format !== "compact") {
            opts.format = "full";
            opts.layers = Math.max(1, Math.min(32, Math.round(Number(p.aztecLayers))));
          }
          if (p.aztecReaderInit) {
            let chosen = opts.layers ? Math.max(1, Math.min(22, Number(opts.layers))) : 0;
            if (!chosen) {
              for (let l = 1; l <= 22; l++) {
                try {
                  rawOne({ bcid: "azteccode", text: rawContent, format: "full", layers: l, readerinit: true });
                  chosen = l;
                  break;
                } catch { /* try next layer count */ }
              }
            }
            opts.format = "full";
            opts.layers = chosen || 1;
            opts.readerinit = true;
          }
        }
      } else if (typeKey === "dotcode") {
        if (p.dotcodeMask !== undefined) opts.mask = Math.max(0, Math.min(3, Math.round(p.dotcodeMask)));
        if (p.dotcodeRatio !== undefined) opts.ratio = p.dotcodeRatio;
      } else if (typeKey === "microqrcode") {
        if (p.microQrVersion && /^M[1-4]$/.test(p.microQrVersion)) opts.version = p.microQrVersion;
      }
      if (p.eciNumber !== undefined || p.qrFnc1First) {
        // Prefix parse codes for bwip's parse/parsefnc grammar.
        opts.text = `${p.qrFnc1First ? "^FNC1" : ""}${p.eciNumber !== undefined ? `^ECI${String(p.eciNumber).padStart(6, "0")}` : ""}${rawContent}`;
      }

      const s = rawOne(opts);
      const m = bitmapToMatrix(s);
      if (!m || !s.pixx || !s.pixy) return null;
      symbolCols = s.pixx;
      symbolRows = s.pixy;
      let pitchX = 3, pitchY = 3;
      if (typeKey === "pdf417") {
        pitchX = Math.max(1, Math.round(Number(p.moduleWidth ?? 3)));
        pitchY = Math.max(2, Math.round(Number(p.rowHeight ?? pitchX * 3)));
      } else if (typeKey === "micropdf417") {
        pitchX = Math.max(1, Math.round(Number(p.moduleWidth ?? 3)));
        pitchY = Math.max(2, Math.round(Number(p.rowHeight ?? pitchX * 2)));
      } else if (typeKey === "dotcode") {
        pitchX = pitchY = Math.max(2, Math.round(p.dotSizeDots ?? Number(p.magnification ?? p.dimension ?? 3)));
      } else {
        pitchX = pitchY = Math.max(1, Math.round(Number(p.magnification ?? p.dimension ?? p.moduleWidth ?? 3)));
      }
      // Keep at least ~2.5 dots per source pixel row/col for PDF/MicroPDF so module boundaries stay sharp.
      let symW = symbolCols * pitchX;
      let symH = symbolRows * pitchY;
      if (typeKey === "pdf417" || typeKey === "micropdf417") {
        // With rowmult:1, pixy is the exact logical row count.
        pitchY = Math.max(2, Math.round(Number(p.rowHeight ?? pitchX * 3)));
        symW = symbolCols * pitchX;
        symH = symbolRows * pitchY;
      } else {
        symW = symbolCols * pitchX;
        symH = symbolRows * pitchY;
      }
      const defaultQzMod = qzMod > 0 ? qzMod : (typeKey === "qrcode" ? 4 : typeKey === "datamatrix" ? 1 : typeKey === "microqrcode" ? 2 : 0);
      const qzPxX = defaultQzMod * pitchX;
      const qzPxY = defaultQzMod * pitchY;
      const left = qzPxX + (p.quietZoneLeft ?? 0) + qzExtra;
      const right = qzPxX + (p.quietZoneRight ?? 0) + qzExtra;
      const top = qzPxY + (p.quietZoneTop ?? 0) + qzExtra;
      const bottom = qzPxY + (p.quietZoneBottom ?? 0) + qzExtra;
      dst = new DotGrid(left + symW + right, top + symH + bottom);
      drawScaledBitmap(dst, m, left, top, symW, symH);
      if (p.quietZoneIndicator) {
        drawQuietMark(dst, 4, Math.round(dst.h / 2), "<");
        drawQuietMark(dst, dst.w - 6, Math.round(dst.h / 2), ">");
      }
      barHeightDots = symH;
      if (p.quietZoneWhiteFill) {
        // White fill is conveyed through bgColor on canvas; thermal ZPL label stock is already white.
      }
    }

    return finishBox(input, p, dst, rot, inkColor, bgColor, {
      symbolCols, symbolRows, barHeightDots, showHri, hriText, fh: 20, fw: 12, hriTop: 0, hriLeft: 0,
    });
  } catch {
    return null;
  }
}

function finishBox(
  _input: AdvancedBarcodeRenderInput,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  p: BarcodeAdvancedProps & Record<string, any>,
  dst: DotGrid,
  rot: string,
  inkColor: string,
  bgColor: string,
  meta: { symbolCols: number; symbolRows: number; barHeightDots: number; showHri: boolean; hriText: string; fh: number; fw: number; hriTop: number; hriLeft: number },
): AdvancedBarcodeBox {
  const uprightGrid = dst.toMatrix();
  const rotated = rotateGrid(uprightGrid, rot);
  const { raster } = matrixToRaster(rotated);
  const pt = rotateOffset(meta.hriLeft, meta.hriTop, dst.w, dst.h, rot);
  const hriFontId = typeof p.hriFontId === "string" && p.hriFontId ? p.hriFontId : "0";
  return {
    widthDots: raster.widthDots,
    heightDots: raster.heightDots,
    raster,
    barHeightDots: meta.barHeightDots,
    showHri: meta.showHri,
    hriText: meta.hriText,
    hriFontHeight: meta.fh,
    hriFontWidth: meta.fw,
    hriFontId,
    hriBoxX: pt.x,
    hriBoxY: pt.y,
    symbolCols: meta.symbolCols,
    symbolRows: meta.symbolRows,
    inkColor,
    bgColor,
  };
}

export function advancedBarcodeGfa(box: AdvancedBarcodeBox): string {
  return gfaFromRaster(box.raster);
}

/** Complete `^FO…^GFA…^FS` (+ optional `^A` HRI text) anchored at explicit top-left `(x, y)` in dots. */
export function advancedBarcodeZplFragment(box: AdvancedBarcodeBox, x: number, y: number, rotation: string): string {
  const x0 = Math.round(x), y0 = Math.round(y);
  const gfa = advancedBarcodeGfa(box);
  const parts = [`^FO${x0},${y0}`, gfa, "^FS"];
  if (box.showHri && box.hriText) {
    const r = (rotation || "N").toUpperCase();
    const esc = box.hriText.replace(/_/g, "_5F").replace(/\^/g, "_5E").replace(/~/g, "_7E");
    if (r === "N") {
      parts.push(`^FO${x0 + Math.round(box.hriBoxX)},${y0 + Math.round(box.hriBoxY)}^A${box.hriFontId}N,${box.hriFontHeight},${box.hriFontWidth}^FH^FD${esc}^FS`);
    } else {
      // For rotated fields place the rotated font field at its rotated anchor with matching font orientation.
      parts.push(`^FO${x0 + Math.round(box.hriBoxX)},${y0 + Math.round(box.hriBoxY)}^A${box.hriFontId}${r},${box.hriFontHeight},${box.hriFontWidth}^FH^FD${esc}^FS`);
    }
  }
  return parts.join("");
}

const zplCache = new Map<string, string | null>();

export function advancedBarcodeZplCached(input: AdvancedBarcodeRenderInput): { zpl: string; box: AdvancedBarcodeBox } | null {
  const key = `${input.type}|${input.longTailSymbology ?? ""}|${input.content}|${JSON.stringify(input.props)}`;

  const box = buildAdvancedBarcodeBox(input);
  if (!box) {
    zplCache.set(key, null);
    return null;
  }
  const zpl = advancedBarcodeZplFragment(box, 0, 0, String(input.props.rotation ?? "N"));
  if (zplCache.size >= 128) {
    const oldest = zplCache.keys().next().value;
    if (oldest !== undefined) zplCache.delete(oldest);
  }
  zplCache.set(key, zpl);
  return { zpl, box };
}

export function clearAdvancedBarcodeCache(): void {
  zplCache.clear();
}
