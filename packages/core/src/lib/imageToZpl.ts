/**
 * Convert a raster image to ZPL ^GFA (Graphic Field ASCII hex) command.
 *
 * Process:
 * 1. Draw image into a canvas at the target dot resolution (rotation baked in)
 * 2. Convert to 1-bit monochrome (threshold)
 * 3. Encode as hex bytes (MSB first, left-to-right)
 * 4. Emit ^GFA,{totalBytes},{totalBytes},{bytesPerRow},{hexData}
 *
 * The canvas preview is painted from the same packed bytes (monoRasterToRgba),
 * so what the editor shows is bit-identical to what the printer receives.
 */
import { isAxisSwapped, type ZplRotation } from '../registry/rotation';
import { decodeImageFile, loadImage } from './loadImage';

export interface GfaResult {
  /** Complete ^GFA command string */
  zpl: string;
  /** Emitted (byte-padded) width in dots */
  widthDots: number;
  /** Emitted height in dots */
  heightDots: number;
}

/** 1-bit raster shared by the ^GFA encoder and the canvas preview. */
export interface MonoRaster {
  /** Packed rows, MSB-first within each byte. 1 = black dot. */
  bytes: Uint8Array;
  bytesPerRow: number;
  /** Byte-padded width the printer receives (multiple of 8). */
  paddedWidth: number;
  /** Visible width the raster was drawn at (post-rotation); pad columns beyond
   *  it are blank. */
  widthDots: number;
  heightDots: number;
}

/** How continuous-tone pixels become dots. `none` is the plain threshold;
 *  `floyd` diffuses the quantisation error (photos, gradients); `ordered` uses
 *  a 4×4 Bayer matrix (stable patterns, thin lines). */
export type DitherMode = "none" | "floyd" | "ordered";

export const DITHER_MODES = ["none", "floyd", "ordered"] as const;

/** Source rectangle kept when rasterizing, normalised 0..1 of the natural
 *  size. `w`/`h` must stay above a sliver so a drag can't collapse the image. */
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: ImageCrop = { x: 0, y: 0, w: 1, h: 1 };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Finite number or the fallback (a NaN axis means "no value stored"). */
const num = (v: number | undefined, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Clamps a stored crop into the source; undefined stays undefined so a plain
 *  image keeps the exact pre-crop encode path. */
export function normalizeCrop(crop?: Partial<ImageCrop> | null): ImageCrop | undefined {
  if (!crop) return undefined;
  const w = Math.max(0.02, clamp01(num(crop.w, 1)));
  const h = Math.max(0.02, clamp01(num(crop.h, 1)));
  return {
    x: Math.min(clamp01(num(crop.x, 0)), 1 - w),
    y: Math.min(clamp01(num(crop.y, 0)), 1 - h),
    w,
    h,
  };
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/** BT.601 luminance over the RGBA pixels (paddedWidth stride). */
function luminanceOf(
  pixels: Uint8ClampedArray,
  paddedWidth: number,
  heightDots: number,
): Float32Array {
  const out = new Float32Array(paddedWidth * heightDots);
  for (let i = 0; i < out.length; i++) {
    const idx = i * 4;
    out[i] =
      0.299 * (pixels[idx] ?? 255) +
      0.587 * (pixels[idx + 1] ?? 255) +
      0.114 * (pixels[idx + 2] ?? 255);
  }
  return out;
}

/** Packs a 0/1 dot map into rows, MSB-first within each byte. */
function packBits(
  on: Uint8Array,
  paddedWidth: number,
  heightDots: number,
): Uint8Array {
  const bytesPerRow = paddedWidth / 8;
  const bytes = new Uint8Array(bytesPerRow * heightDots);
  for (let row = 0; row < heightDots; row++) {
    for (let byteIdx = 0; byteIdx < bytesPerRow; byteIdx++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const px = byteIdx * 8 + bit;
        if (on[row * paddedWidth + px]) byte |= 0x80 >> bit;
      }
      bytes[row * bytesPerRow + byteIdx] = byte;
    }
  }
  return bytes;
}

/** Threshold RGBA pixels (paddedWidth stride) into packed 1-bit rows.
 *  BT.601 luminance; lum < threshold = black dot. `dither` shapes the dot map
 *  before packing, so preview and print stay bit-identical. */
export function packMonoBits(
  pixels: Uint8ClampedArray,
  paddedWidth: number,
  heightDots: number,
  threshold: number,
  dither: DitherMode = "none",
): Uint8Array {
  const count = paddedWidth * heightDots;
  const on = new Uint8Array(count);
  if (dither === "none") {
    for (let i = 0; i < count; i++) {
      const idx = i * 4;
      const lum =
        0.299 * (pixels[idx] ?? 255) +
        0.587 * (pixels[idx + 1] ?? 255) +
        0.114 * (pixels[idx + 2] ?? 255);
      if (lum < threshold) on[i] = 1;
    }
    return packBits(on, paddedWidth, heightDots);
  }

  const lum = luminanceOf(pixels, paddedWidth, heightDots);
  if (dither === "ordered") {
    // Shift each pixel by −48..+48 before the fixed threshold: the classic
    // 4×4 Bayer pattern, at a strength that keeps text-like art legible.
    for (let y = 0; y < heightDots; y++) {
      for (let x = 0; x < paddedWidth; x++) {
        const i = y * paddedWidth + x;
        const bias = (((BAYER4[y & 3]?.[x & 3] ?? 0) + 0.5) / 16 - 0.5) * 96;
        if ((lum[i] ?? 255) + bias < threshold) on[i] = 1;
      }
    }
    return packBits(on, paddedWidth, heightDots);
  }

  // Floyd–Steinberg, left-to-right. Errors beyond the edges are dropped.
  for (let y = 0; y < heightDots; y++) {
    for (let x = 0; x < paddedWidth; x++) {
      const i = y * paddedWidth + x;
      const old = lum[i] ?? 255;
      const black = old < threshold;
      if (black) on[i] = 1;
      const err = old - (black ? 0 : 255);
      if (x + 1 < paddedWidth) lum[i + 1] = (lum[i + 1] ?? 0) + (err * 7) / 16;
      if (y + 1 < heightDots) {
        const down = i + paddedWidth;
        if (x > 0) lum[down - 1] = (lum[down - 1] ?? 0) + (err * 3) / 16;
        lum[down] = (lum[down] ?? 0) + (err * 5) / 16;
        if (x + 1 < paddedWidth) lum[down + 1] = (lum[down + 1] ?? 0) + err / 16;
      }
    }
  }
  return packBits(on, paddedWidth, heightDots);
}

/** Expand the packed bits back to RGBA for the WYSIWYG preview: black where
 *  the printer fires a dot, transparent elsewhere (label shows through).
 *  Pad columns beyond widthDots are dropped; they never print ink. */
export function monoRasterToRgba(raster: MonoRaster): Uint8ClampedArray<ArrayBuffer> {
  const { bytes, bytesPerRow, widthDots, heightDots } = raster;
  const rgba = new Uint8ClampedArray(widthDots * heightDots * 4);
  for (let y = 0; y < heightDots; y++) {
    for (let x = 0; x < widthDots; x++) {
      const black = ((bytes[y * bytesPerRow + (x >> 3)] ?? 0) & (0x80 >> (x & 7))) !== 0;
      if (black) rgba[(y * widthDots + x) * 4 + 3] = 255;
    }
  }
  return rgba;
}

/** Hex-encode a packed raster as the ^GFA command. */
export function gfaFromRaster(raster: MonoRaster): string {
  const { bytes, bytesPerRow } = raster;
  const hexChars: string[] = [];
  for (const byte of bytes) {
    hexChars.push(byte.toString(16).toUpperCase().padStart(2, "0"));
  }
  return `^GFA,${bytes.length},${bytes.length},${bytesPerRow},${hexChars.join("")}`;
}

/** Row count for a width-scaled image, clamped to 1: a very wide/short source
 *  rounds to 0 but still prints one row, and the ^FT bottom anchor must agree.
 *  Single source for the aspect math shared by the raster and the emit height. */
export function scaledHeightDots(widthDots: number, srcWidth: number, srcHeight: number): number {
  return Math.max(1, Math.round(widthDots * (srcHeight / srcWidth)));
}

/** Draw a loaded image at dot resolution on white, threshold it, and return the
 *  packed 1-bit raster. `^GF` has no orientation letter, so a non-N rotation is
 *  baked into the drawn pixels (axes swap on R/B). The single encoder for both
 *  the ^GFA emit and the preview, so their pixel/threshold/packing can't drift.
 *  Null when no 2d context is available or the image has no intrinsic width
 *  (dimensionless SVGs report naturalWidth 0 in Firefox; aspect would be NaN). */
export function rasterizeMono(
  img: HTMLImageElement,
  widthDots: number,
  threshold: number,
  rotation: ZplRotation = 'N',
  dither: DitherMode = 'none',
  crop?: ImageCrop,
): MonoRaster | null {
  // widthDots<=0 (a degenerate ^GF import with bytesPerRow 0) would leave a 0
  // canvas dimension, and getImageData throws IndexSizeError on it; fail safe
  // to a placeholder instead of crashing the render. Headless: no canvas.
  if (typeof document === "undefined" || widthDots <= 0 || !img.naturalWidth) return null;
  const box = normalizeCrop(crop);
  const srcX = Math.floor((box?.x ?? 0) * img.naturalWidth);
  const srcY = Math.floor((box?.y ?? 0) * img.naturalHeight);
  const srcW = Math.max(1, Math.round((box?.w ?? 1) * img.naturalWidth));
  const srcH = Math.max(1, Math.round((box?.h ?? 1) * img.naturalHeight));
  const uprightH = scaledHeightDots(widthDots, srcW, srcH);
  const swap = isAxisSwapped(rotation);
  const outW = swap ? uprightH : widthDots;
  const outH = swap ? widthDots : uprightH;

  // bytesPerRow must be a whole number (width padded to 8-bit boundary)
  const bytesPerRow = Math.ceil(outW / 8);
  const paddedWidth = bytesPerRow * 8;

  const canvas = document.createElement("canvas");
  canvas.width = paddedWidth;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // White background (ZPL: 0 = white); also flattens alpha the way the
  // printer sees it.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, paddedWidth, outH);
  ctx.save();
  switch (rotation) {
    case 'R': ctx.translate(uprightH, 0); ctx.rotate(Math.PI / 2); break;
    case 'I': ctx.translate(widthDots, uprightH); ctx.rotate(Math.PI); break;
    case 'B': ctx.translate(0, widthDots); ctx.rotate(-Math.PI / 2); break;
  }
  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, widthDots, uprightH);
  ctx.restore();

  const pixels = ctx.getImageData(0, 0, paddedWidth, outH).data;
  return {
    bytes: packMonoBits(pixels, paddedWidth, outH, threshold, dither),
    bytesPerRow,
    paddedWidth,
    widthDots: outW,
    heightDots: outH,
  };
}

/** WYSIWYG preview canvas from the same raster the emit encodes. Upright; the
 *  canvas turns it via rotatedGroupTransform. */
export function monoPreviewCanvas(
  img: HTMLImageElement,
  widthDots: number,
  threshold: number,
  dither: DitherMode = 'none',
  crop?: ImageCrop,
): HTMLCanvasElement | null {
  const raster = rasterizeMono(img, widthDots, threshold, 'N', dither, crop);
  return raster ? rasterPreviewCanvas(raster) : null;
}

/** The packed raster as a canvas, shared by the source-image path and the
 *  decoded-^GF one so both previews are drawn identically. */
export function rasterPreviewCanvas(raster: MonoRaster): HTMLCanvasElement | null {
  // A degenerate raster would make ImageData throw (same guard as rasterizeMono).
  if (raster.widthDots <= 0 || raster.heightDots <= 0) return null;
  const canvas = document.createElement("canvas");
  canvas.width = raster.widthDots;
  canvas.height = raster.heightDots;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(
    new ImageData(monoRasterToRgba(raster), raster.widthDots, raster.heightDots),
    0,
    0,
  );
  return canvas;
}

/**
 * @param dataUrl   The image as a data-URL
 * @param widthDots Target width in dots (height derived from aspect ratio)
 * @param threshold Luminance cut for black (default 128)
 * @param rotation  Baked-in orientation (default 'N')
 */
export async function imageToGFA(
  dataUrl: string,
  widthDots: number,
  threshold = 128,
  rotation: ZplRotation = 'N',
  dither: DitherMode = 'none',
  crop?: ImageCrop,
): Promise<GfaResult> {
  return gfaFromImage(
    await loadImage(dataUrl, 'Failed to load image for GFA conversion'),
    widthDots,
    threshold,
    rotation,
    dither,
    crop,
  );
}

/** Same encode from an already-decoded image, for callers that had to decode
 *  first to check it: a second decode of the same source costs its own timeout
 *  budget. */
export function gfaFromImage(
  img: HTMLImageElement,
  widthDots: number,
  threshold = 128,
  rotation: ZplRotation = 'N',
  dither: DitherMode = 'none',
  crop?: ImageCrop,
): GfaResult {
  const raster = rasterizeMono(img, widthDots, threshold, rotation, dither, crop);
  if (!raster) throw new Error("Could not rasterize image");
  return {
    zpl: gfaFromRaster(raster),
    widthDots: raster.paddedWidth,
    heightDots: raster.heightDots,
  };
}

/** ^GF for an image file at its own size, one pixel per dot, without touching the image cache. */
export async function encodeGraphicFile(file: File, threshold = 128): Promise<GfaResult> {
  const { img } = await decodeImageFile(file);
  return gfaFromImage(img, img.naturalWidth, threshold);
}
