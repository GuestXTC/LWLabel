import { createCanvas, loadImage, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import bwipjs from "bwip-js";
import { PNG } from "pngjs";
import type { LabelObject } from "@lwlabel/core/types/Group";
import type { LeafObject } from "@lwlabel/core/registry";
import type { MonoRaster } from "../../lib/labelRaster";
import { renderShape } from "../../lib/shapeRender";
import { buildBwipOptions, getDisplaySize } from "../../components/Canvas/bwipHelpers";
import {
  barcodeFtAnchorOffset,
  isBarcode,
  qrPrintsAsGraphic,
} from "@lwlabel/core/lib/objectBounds";
import { qrByHeight } from "@lwlabel/core/registry/qrcode";
import { bwipPngWithRetry } from "../bwipPng";
import { registerPrintLabZpl, PRINTLAB_FONT_FAMILY } from "../../../tests/lib/printLabFont";
import { monoFromRgba } from "../../lib/labelRaster";

/** A barcode's rendered footprint in label dots (already scaled to the target
 *  dpmm), with padding added by the caller for scanning. */
export interface DrawnBarcodeRect {
  objectId: string;
  type: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GoldenRender {
  raster: MonoRaster;
  png: Buffer;
  barcodes: DrawnBarcodeRect[];
}

const BOUNDS_KEYS = new Set([
  "fontHeight",
  "fontWidth",
  "blockWidth",
  "width",
  "height",
  "thickness",
  "edgeTop",
  "edgeRight",
  "edgeBottom",
  "edgeLeft",
  "length",
  "widthDots",
  "heightDots",
  "moduleWidth",
  "rowHeight",
  "magnification",
  "dimension",
]);

/** Scale the base 8-dpmm design to another head density. Coordinates and
 *  dot-valued sizes grow by `dpmm / 8`; pure counts (quality, columns,
 *  rounding level, model number) stay untouched. */
export function scaleObjectsForDpmm(objects: readonly LabelObject[], dpmm: number): LabelObject[] {
  const f = dpmm / 8;
  const propsOf = (obj: LabelObject): Record<string, unknown> =>
    (obj as { props?: Record<string, unknown> }).props ?? {};
  if (f === 1) {
    return objects.map((obj) => ({ ...obj, props: { ...propsOf(obj) } }) as unknown as LabelObject);
  }
  const scaleObj = (obj: LabelObject): LabelObject => {
    const next = { ...obj } as unknown as Record<string, unknown>;
    next.x = Math.round(((next.x as number) ?? 0) * f);
    next.y = Math.round(((next.y as number) ?? 0) * f);
    const props = { ...propsOf(obj) };
    for (const key of Object.keys(props)) {
      if (BOUNDS_KEYS.has(key) && typeof props[key] === "number") {
        const v = props[key] as number;
        if (v > 0) props[key] = Math.max(1, Math.round(v * f));
      }
    }
    next.props = props;
    if (Array.isArray(next.children)) {
      next.children = (next.children as LabelObject[]).map(scaleObj);
    }
    return next as unknown as LabelObject;
  };
  return objects.map(scaleObj);
}

function rasterToPng(raster: MonoRaster): Buffer {
  const png = new PNG({ width: raster.width, height: raster.height });
  const stride = Math.ceil(raster.width / 8);
  for (let y = 0; y < raster.height; y++) {
    for (let x = 0; x < raster.width; x++) {
      const bit = ((raster.mono[y * stride + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1;
      const v = bit ? 0 : 255;
      const i = (y * raster.width + x) * 4;
      png.data[i] = v;
      png.data[i + 1] = v;
      png.data[i + 2] = v;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

/** RGBA buffer for ZXing: ink is black (0), paper is white (255). */
export function rasterToRgba(raster: MonoRaster): Uint8ClampedArray {
  const out = new Uint8ClampedArray(raster.width * raster.height * 4);
  const stride = Math.ceil(raster.width / 8);
  for (let y = 0; y < raster.height; y++) {
    for (let x = 0; x < raster.width; x++) {
      const bit = ((raster.mono[y * stride + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1;
      const v = bit ? 0 : 255;
      const i = (y * raster.width + x) * 4;
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
  }
  return out;
}

function isWideChar(ch: string): boolean {
  return ch.codePointAt(0)! > 0x7e;
}

/** Deterministic pseudo-glyph for CJK and other non-ASCII code points.
 *  The golden harness compares print channels, not font shaping (font suites
 *  cover that separately), and system CJK fonts differ between Windows,
 *  macOS and Linux CI. A fixed block pattern keeps the 80 PNG baselines
 *  byte-identical on all three platforms while still exercising ink layout,
 *  wrapping and raster density. */
function drawBlockGlyph(ctx: SKRSContext2D, code: number, x: number, y: number, size: number): void {
  const pad = Math.max(1, Math.round(size * 0.12));
  const inner = size - pad * 2;
  const grid = 5;
  const cell = Math.max(1, inner / grid);
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const on = ((code >> ((gx + gy * 3) % 16)) ^ (gx * 7 + gy * 13 + code)) & 1;
      if (on) {
        ctx.fillRect(Math.round(x + pad + gx * cell), Math.round(y + pad + gy * cell), Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

function measureMixed(ctx: SKRSContext2D, text: string, fontSize: number): number {
  let width = 0;
  let ascii = "";
  const flush = (): void => {
    if (ascii) {
      width += ctx.measureText(ascii).width;
      ascii = "";
    }
  };
  for (const ch of text) {
    if (isWideChar(ch)) {
      flush();
      width += fontSize;
    } else {
      ascii += ch;
    }
  }
  flush();
  return width;
}

function drawMixed(ctx: SKRSContext2D, text: string, x: number, y: number, fontSize: number): void {
  let cursor = x;
  let ascii = "";
  let asciiStart = x;
  const flush = (): void => {
    if (ascii) {
      ctx.fillText(ascii, asciiStart, y);
      ascii = "";
    }
  };
  for (const ch of text) {
    if (isWideChar(ch)) {
      flush();
      drawBlockGlyph(ctx, ch.codePointAt(0)!, cursor, y, fontSize);
      cursor += fontSize;
      asciiStart = cursor;
    } else {
      if (!ascii) asciiStart = cursor;
      ascii += ch;
      cursor = asciiStart + ctx.measureText(ascii).width;
    }
  }
  flush();
}

function wrapWords(ctx: SKRSContext2D, text: string, maxWidth: number, fontSize: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measureMixed(ctx, candidate, fontSize) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function drawText(ctx: SKRSContext2D, obj: LabelObject): void {
  const p = ((obj as { props?: Record<string, unknown> }).props ?? {}) as {
    content?: string;
    fontHeight?: number;
    fontWidth?: number;
    rotation?: string;
    reverse?: boolean;
    textMode?: string;
    blockWidth?: number;
  };
  const content = p.content ?? "";
  const fontSize = Math.max(4, p.fontHeight ?? 30);
  ctx.save();
  ctx.font = `${fontSize}px "${PRINTLAB_FONT_FAMILY}"`;
  ctx.textBaseline = "top";
  ctx.fillStyle = p.reverse ? "#ffffff" : "#000000";
  const lines = p.textMode === "fb" && (p.blockWidth ?? 0) > 0
    ? wrapWords(ctx, content, p.blockWidth ?? 0, fontSize)
    : content.split("\n");
  const widths = lines.map((line) => measureMixed(ctx, line, fontSize));
  const blockW = Math.max(1, ...widths);
  const blockH = Math.max(1, lines.length * fontSize);
  const scaleX = (p.fontWidth ?? 0) > 0 ? (p.fontWidth ?? 0) / fontSize : 1;
  const rot = p.rotation ?? "N";
  ctx.translate(obj.x, obj.y);
  if (rot === "R") {
    ctx.translate(blockH, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rot === "I") {
    ctx.translate(blockW, blockH);
    ctx.rotate(Math.PI);
  } else if (rot === "B") {
    ctx.translate(0, blockW);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.scale(scaleX, 1);
  lines.forEach((line, index) => drawMixed(ctx, line, 0, index * fontSize, fontSize));
  ctx.restore();
}

function drawImagePlaceholder(ctx: SKRSContext2D, obj: LabelObject): void {
  const p = ((obj as { props?: Record<string, unknown> }).props ?? {}) as {
    widthDots?: number;
    heightDots?: number;
  };
  const w = Math.max(1, p.widthDots ?? 100);
  const h = Math.max(1, p.heightDots ?? 100);
  const cell = 16;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const dark = ((x / cell + y / cell) % 2 === 0) || x < cell || y < cell || x + cell > w || y + cell > h;
      ctx.fillStyle = dark ? "#000000" : "#ffffff";
      ctx.fillRect(obj.x + x, obj.y + y, Math.min(cell, w - x), Math.min(cell, h - y));
    }
  }
  ctx.fillStyle = "#000000";
  ctx.font = `${Math.max(8, Math.min(w, h) * 0.16)}px "${PRINTLAB_FONT_FAMILY}"`;
  ctx.textBaseline = "middle";
  ctx.fillText("IMG", obj.x + w * 0.36, obj.y + h * 0.5);
}

async function drawBarcode(
  ctx: SKRSContext2D,
  obj: LabelObject,
  dpmm: number,
): Promise<DrawnBarcodeRect | null> {
  const leaf = obj as LeafObject;
  const opts = buildBwipOptions(leaf, dpmm, dpmm);
  if (!opts) return null;
  const png = await bwipPngWithRetry(opts as unknown as Record<string, unknown>);
  const bwipImage = await loadImage(png);
  const displaySize = getDisplaySize(leaf, bwipImage as unknown as HTMLCanvasElement, dpmm, dpmm);
  const p = ((obj as { props?: Record<string, unknown> }).props ?? {}) as {
    content?: string;
    rotation?: "N" | "R" | "I" | "B";
    magnification?: number;
  };
  const drawY =
    obj.type === "qrcode" && obj.positionType !== "FT" && !qrPrintsAsGraphic(leaf)
      ? obj.y + qrByHeight(obj.props)
      : obj.y;
  const crop = displaySize.bitmapCrop ?? { x: 0, y: 0, width: bwipImage.width, height: bwipImage.height };
  const ub = displaySize.upright;
  const rot = p.rotation ?? "N";
  ctx.save();
  const gQr = qrPrintsAsGraphic(leaf);
  const ftOff =
    obj.positionType === "FT" && isBarcode(leaf)
      ? barcodeFtAnchorOffset(gQr ? "N" : rot, ub.barW, ub.barH)
      : { x: 0, y: 0 };
  const bboxTopLeftX = obj.x + ftOff.x - displaySize.barLeftPx;
  const bboxTopLeftY = drawY + ftOff.y - displaySize.barTopPx;
  ctx.translate(bboxTopLeftX, bboxTopLeftY);
  if (rot === "R") {
    ctx.translate(ub.h, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rot === "I") {
    ctx.translate(ub.w, ub.h);
    ctx.rotate(Math.PI);
  } else if (rot === "B") {
    ctx.translate(0, ub.w);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(bwipImage, crop.x, crop.y, crop.width, crop.height, ub.barLeftPx, ub.barTopPx, ub.barW, ub.barH);
  ctx.restore();
  return {
    objectId: obj.id,
    type: obj.type,
    content: p.content ?? "",
    x: Math.round(bboxTopLeftX),
    y: Math.round(bboxTopLeftY),
    width: Math.max(1, Math.round(ub.w)),
    height: Math.max(1, Math.round(ub.h)),
  };
}

/** Renders one golden sample at one density with the deterministic reference
 *  pipeline used for the baseline PNGs and every channel's parity checks. */
export async function renderGoldenSample(
  sample: { widthMm: number; heightMm: number; objects: readonly LabelObject[] },
  dpmm: number,
): Promise<GoldenRender> {
  registerPrintLabZpl();
  const width = Math.max(1, Math.round(sample.widthMm * dpmm));
  const height = Math.max(1, Math.round(sample.heightMm * dpmm));
  const canvas: Canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  const objects = scaleObjectsForDpmm(sample.objects, dpmm);
  const barcodes: DrawnBarcodeRect[] = [];
  for (const obj of objects) {
    if (obj.type === "text") {
      ctx.save();
      drawText(ctx, obj);
      ctx.restore();
    } else if (obj.type === "box" || obj.type === "ellipse" || obj.type === "line") {
      renderShape(ctx as unknown as CanvasRenderingContext2D, obj);
    } else if (obj.type === "image") {
      drawImagePlaceholder(ctx, obj);
    } else {
      const drawn = await drawBarcode(ctx, obj, dpmm);
      if (drawn) barcodes.push(drawn);
    }
  }
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const raster = monoFromRgba(rgba, width, height, { blockScale: 1, threshold: 128 });
  const png = rasterToPng(raster);
  return { raster, png, barcodes };
}

export { bwipjs };