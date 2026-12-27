import { inflateSync } from "node:zlib";
import { MultiFormatReader, RGBLuminanceSource, BinaryBitmap, HybridBinarizer, DecodeHintType, BarcodeFormat } from "@zxing/library";
import { writePdf } from "@lwlabel/core/lib/pdfWriter";
import type { MonoRaster } from "../../lib/labelRaster";
import { tsplFromMono } from "../../lib/tspl";
import { packDibRows } from "../../lib/localBitmap";
import { rasterToRgba, type DrawnBarcodeRect } from "./goldenRenderer";

/** Decodes the single Flate 1-bit image embedded by writePdf. Returns the
 *  un-inverted mono raster in LWLabel's 1=ink convention. */
export function extractPdfRaster(pdf: Uint8Array): MonoRaster {
  const buf = Buffer.from(pdf);
  const head = buf.subarray(0, Math.min(buf.length, 2048)).toString("latin1");
  const img = head.indexOf("/Subtype /Image");
  if (img < 0) throw new Error("PDF has no image XObject");
  const dictEnd = buf.indexOf("stream\n", img, "latin1");
  if (dictEnd < 0) throw new Error("PDF image has no stream");
  const dict = buf.subarray(img, dictEnd).toString("latin1");
  const w = Number(/\/Width (\d+)/.exec(dict)?.[1]);
  const h = Number(/\/Height (\d+)/.exec(dict)?.[1]);
  const len = Number(/\/Length (\d+)/.exec(dict)?.[1]);
  if (!(w > 0) || !(h > 0) || !(len > 0)) throw new Error("PDF image dict is incomplete");
  const start = dictEnd + "stream\n".length;
  const deflated = buf.subarray(start, start + len);
  const raw = inflateSync(deflated);
  const mono = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) mono[i] = ~(raw[i] ?? 0) & 0xff;
  return { width: w, height: h, mono };
}

export interface TsplParseResult {
  widthMm: number;
  heightMm: number;
  raster: MonoRaster;
  bitmapCommands: number;
}

/** Parses tsplFromMono's real binary TSPL job back into a 1-bit raster,
 *  proving the printed byte stream matches the source dots 1:1 (including
 *  the inverted bit sense and right-edge padding). */
export function parseTsplRaster(job: Uint8Array): TsplParseResult {
  const find = (needle: string, from: number): number => {
    const n = Buffer.from(needle, "latin1");
    return Buffer.from(job).indexOf(n, from);
  };
  const headerEnd = find("CLS\r\n", 0);
  if (headerEnd < 0) throw new Error("TSPL header has no CLS");
  const header = Buffer.from(job.subarray(0, headerEnd)).toString("latin1");
  const size = /SIZE ([\d.]+) mm,([\d.]+) mm/.exec(header);
  if (!size) throw new Error("TSPL header has no SIZE");
  const widthMm = Number(size[1]);
  const heightMm = Number(size[2]);
  let pos = headerEnd + "CLS\r\n".length;
  const rows = new Map<number, { stride: number; data: Uint8Array }>();
  let width = 0;
  let height = 0;
  let bitmapCommands = 0;
  const token = Buffer.from("BITMAP 0,", "latin1");
  while (pos < job.length) {
    const at = Buffer.from(job).indexOf(token, pos);
    if (at < 0) break;
    const lineEnd = Buffer.from(job).indexOf(Buffer.from(",", "latin1"), at + token.length);
    // Header format: BITMAP 0,<y>,<stride>,<rows>,<bitsPerPixel>,
    const rest = Buffer.from(job.subarray(at, at + 96)).toString("latin1");
    const m = /^BITMAP 0,(\d+),(\d+),(\d+),(\d+),/.exec(rest);
    if (!m) throw new Error("Malformed BITMAP header");
    const y = Number(m[1]);
    const stride = Number(m[2]);
    const bandRows = Number(m[3]);
    const commaEnd = at + m[0].length;
    if (lineEnd < 0) throw new Error("TSPL BITMAP header truncated");
    const data = job.subarray(commaEnd, commaEnd + stride * bandRows);
    rows.set(y, { stride, data });
    width = stride * 8;
    height = Math.max(height, y + bandRows);
    pos = commaEnd + stride * bandRows + 2; // trailing CRLF
    bitmapCommands += 1;
    if (bitmapCommands > 100000) throw new Error("TSPL parser did not advance");
  }
  if (bitmapCommands === 0) throw new Error("TSPL job has no BITMAP");
  const stride = Math.ceil(width / 8);
  const mono = new Uint8Array(stride * height);
  for (const [y, band] of rows) {
    for (let r = 0; r < band.data.length / band.stride; r++) {
      for (let b = 0; b < band.stride; b++) {
        const v = band.data[r * band.stride + b] ?? 0;
        mono[(y + r) * stride + b] = ~v & 0xff;
      }
    }
  }
  return { widthMm, heightMm, raster: { width, height, mono }, bitmapCommands };
}

/** Packs a raster the same way the Windows GDI print path does and unpacks it
 *  again, returning the round-tripped raster plus the row-alignment proof. */
export function roundTripGdiRaster(raster: MonoRaster): { raster: MonoRaster; packedLength: number; aligned: boolean } {
  const packed = packDibRows(raster);
  const dibStride = Math.ceil(raster.width / 32) * 4;
  const srcStride = Math.ceil(raster.width / 8);
  const mono = new Uint8Array(srcStride * raster.height);
  for (let y = 0; y < raster.height; y++) {
    mono.set(packed.subarray(y * dibStride, y * dibStride + srcStride), y * srcStride);
  }
  return {
    raster: { width: raster.width, height: raster.height, mono },
    packedLength: packed.length,
    aligned: packed.length === dibStride * raster.height && packed.length % 4 === 0,
  };
}

const FORMAT_BY_TYPE: Record<string, BarcodeFormat> = {
  code128: BarcodeFormat.CODE_128,
  code39: BarcodeFormat.CODE_39,
  ean13: BarcodeFormat.EAN_13,
  qrcode: BarcodeFormat.QR_CODE,
  datamatrix: BarcodeFormat.DATA_MATRIX,
};

export interface ScanRecord {
  objectId: string;
  type: string;
  expected: string;
  decoded: string | null;
  format: string | null;
  ok: boolean;
  /** Scan window in label dots, including the quiet-zone padding. */
  window: { x: number; y: number; width: number; height: number };
}

function cropRaster(raster: MonoRaster, x: number, y: number, width: number, height: number): MonoRaster {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(raster.width, Math.ceil(x + width));
  const y1 = Math.min(raster.height, Math.ceil(y + height));
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const srcStride = Math.ceil(raster.width / 8);
  const stride = Math.ceil(w / 8);
  const mono = new Uint8Array(stride * h);
  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const sx = x0 + rx;
      const sy = y0 + ry;
      if ((raster.mono[sy * srcStride + (sx >> 3)] ?? 0) & (0x80 >> (sx & 7))) {
        mono[ry * stride + (rx >> 3)] = (mono[ry * stride + (rx >> 3)] ?? 0) | (0x80 >> (rx & 7));
      }
    }
  }
  return { width: w, height: h, mono };
}

/** Runs the ZXing multi-format decoder over an isolated barcode window of the
 *  final 1-bit raster. This is a deterministic software scan (luminance +
 *  binarizer + format decoder), not a physical scanner; device-lab scans are
 *  recorded separately by the P4 compatibility lab. */
export function scanBarcodeInRaster(
  raster: MonoRaster,
  barcode: DrawnBarcodeRect,
  dpmm: number,
): ScanRecord {
  // Scanners retry with a wider settle margin when the first ROI fails (a
  // barcode printed tight against a reverse panel or with HRI text below it
  // may need more white air than the bare symbol box). Try a tight pad first
  // so nearby frames/labels do not leak into the window, then open up to 2 mm.
  const pads = [
    Math.max(2, Math.round(dpmm * 0.5)),
    Math.max(4, dpmm),
    Math.max(8, dpmm * 2),
  ];
  const format = FORMAT_BY_TYPE[barcode.type];
  let decoded: string | null = null;
  let gotFormat: string | null = null;
  let lastWindow = { x: 0, y: 0, width: 0, height: 0 };
  for (const pad of pads) {
    const wx = barcode.x - pad;
    const wy = barcode.y - pad;
    const ww = barcode.width + pad * 2;
    const wh = barcode.height + pad * 2;
    lastWindow = { x: wx, y: wy, width: ww, height: wh };
    const cropped = cropRaster(raster, wx, wy, ww, wh);
    const rgba = rasterToRgba(cropped);
    const luminances = new Uint8ClampedArray(cropped.width * cropped.height);
    for (let i = 0; i < luminances.length; i++) luminances[i] = rgba[i * 4] ?? 255;
    const hints = new Map<number, unknown>();
    if (format !== undefined) hints.set(DecodeHintType.POSSIBLE_FORMATS, [format]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    try {
      const source = new RGBLuminanceSource(luminances, cropped.width, cropped.height);
      const bitmap = new BinaryBitmap(new HybridBinarizer(source));
      const result = new MultiFormatReader().decode(bitmap, hints);
      decoded = result.getText();
      gotFormat = String(result.getBarcodeFormat());
      break;
    } catch {
      decoded = null;
    }
  }
  const expected = barcode.content;
  const ok = decoded !== null && (decoded === expected || decoded.startsWith(expected));
  return {
    objectId: barcode.objectId,
    type: barcode.type,
    expected,
    decoded,
    format: gotFormat,
    ok,
    window: lastWindow,
  };
}

export function pdfOfRaster(raster: MonoRaster, widthMm: number, heightMm: number): Uint8Array {
  return writePdf([{ widthMm, heightMm, width: raster.width, height: raster.height, mono: raster.mono }], {
    producer: "LWLabel Golden Suite",
    title: "golden",
  });
}

export function tsplOfRaster(raster: MonoRaster, widthMm: number, heightMm: number): Uint8Array {
  return tsplFromMono(raster, { widthMm, heightMm, copies: 1, density: 8 });
}