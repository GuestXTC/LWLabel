import { mmToDots } from "@lwlabel/core/lib/coordinates";
import type { PdfPage } from "@lwlabel/core/lib/pdfWriter";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { printerPreviewLayout, printerRenderDims } from "./printerPreview";
import type { PrinterBitmap } from "./zebraGraphic";

export type MonoRaster = Pick<PdfPage, "width" | "height" | "mono">;

/** The label's size in physical head dots, the raster every renderer is brought to. */
export function labelDots(label: LabelConfig): { width: number; height: number } {
  return { width: mmToDots(label.widthMm, label.dpmm), height: mmToDots(label.heightMm, label.dpmm) };
}

/** The label's part of the head raster, cropped like the preview overlay. */
export function monoFromPrinterBitmap(bmp: PrinterBitmap, label: { width: number; height: number }): MonoRaster {
  const { crop } = printerPreviewLayout(printerRenderDims(bmp), label);
  const stride = Math.ceil(crop.width / 8);
  const srcStride = bmp.width / 8;
  const mono = new Uint8Array(stride * crop.height);
  for (let y = 0; y < crop.height; y++) {
    for (let x = 0; x < crop.width; x++) {
      const sx = crop.x + x;
      const bit = ((bmp.mono[(crop.y + y) * srcStride + (sx >> 3)] ?? 0) >> (7 - (sx & 7))) & 1;
      if (bit) mono[y * stride + (x >> 3)] = (mono[y * stride + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
    }
  }
  return { width: crop.width, height: crop.height, mono };
}

/** Ink coverage threshold on the block mean (0 = solid ink, 255 = paper):
 *  a dot is ink when the glyph covers it more than this. 128 = half coverage,
 *  which is what a 300-600 dpi laser does and keeps a stem that clips the dot
 *  instead of dropping it. */
export const RASTER_THRESHOLD = 128;

/** How much finer than the head grid the label is rastered before the dots
 *  are decided. A PDF raster or a renderer that already outputs head dots is
 *  sampled 1:1; a canvas capture is taken at 2x and averaged down, so a
 *  glyph's stems are judged by the ink they put on the dot rather than by
 *  where one antialiased sample happened to land. */
export const RASTER_OVERSAMPLE = 2;

export interface MonoOptions {
  /** Source pixels per head dot in each axis; 1 samples the grid directly. */
  blockScale?: number;
  /** Ink threshold on the mean coverage, 0-255. */
  threshold?: number;
}

/** Places the image on a white raster of the label's dot size and thresholds it, so a rendered PNG and the
 *  canvas capture become the same 1-bit raster. Unscaled: Labelary rounds the size to a pixel less
 *  (measured 799 by 1199 for 100 by 150 mm at 8 dpmm) and resampling would blur every edge before the threshold. */
export async function monoFromImageUrl(
  url: string,
  dots: { width: number; height: number },
  options: MonoOptions = {},
): Promise<MonoRaster> {
  const blockScale = Math.max(1, Math.round(options.blockScale ?? 1));
  const srcWidth = dots.width * blockScale;
  const srcHeight = dots.height * blockScale;
  const image = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = srcWidth;
  canvas.height = srcHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, srcWidth, srcHeight);
  ctx.drawImage(image, 0, 0, srcWidth, srcHeight);
  return monoFromRgba(ctx.getImageData(0, 0, srcWidth, srcHeight).data, srcWidth, srcHeight, options);
}

/** Thresholds RGBA pixels at mid grey into ^GF rows. A transparent pixel counts as paper.
 *  With `blockScale > 1` each output dot is the mean coverage of its block, so a thin
 *  CJK stroke survives at its real ink mass instead of depending on one sample's grey. */
export function monoFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: MonoOptions = {},
): MonoRaster {
  const scale = Math.max(1, Math.round(options.blockScale ?? 1));
  const threshold = options.threshold ?? RASTER_THRESHOLD;
  const outWidth = Math.floor(width / scale);
  const outHeight = Math.floor(height / scale);
  const stride = Math.ceil(outWidth / 8);
  const mono = new Uint8Array(stride * outHeight);
  const samples = scale * scale;
  for (let dy = 0; dy < outHeight; dy++) {
    const y0 = dy * scale;
    for (let dx = 0; dx < outWidth; dx++) {
      let sum = 0;
      const x0 = dx * scale;
      for (let sy = 0; sy < scale; sy++) {
        const rowBase = (y0 + sy) * width;
        for (let sx = 0; sx < scale; sx++) {
          const o = (rowBase + x0 + sx) * 4;
          const a = (data[o + 3] ?? 0) / 255;
          const luma = (0.299 * (data[o] ?? 0) + 0.587 * (data[o + 1] ?? 0) + 0.114 * (data[o + 2] ?? 0)) * a + 255 * (1 - a);
          sum += luma;
        }
      }
      if (sum / samples < threshold) mono[dy * stride + (dx >> 3)] = (mono[dy * stride + (dx >> 3)] ?? 0) | (0x80 >> (dx & 7));
    }
  }
  return { width: outWidth, height: outHeight, mono };
}

/** The raster as a PNG data URL for a print window. */
export function rasterToDataUrl(raster: MonoRaster): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = raster.width;
  canvas.height = raster.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const stride = Math.ceil(raster.width / 8);
  const rgba = new Uint8ClampedArray(raster.width * raster.height * 4);
  for (let y = 0; y < raster.height; y++) {
    for (let x = 0; x < raster.width; x++) {
      const v = ((raster.mono[y * stride + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1 ? 0 : 255;
      const o = (y * raster.width + x) * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v;
      rgba[o + 3] = 255;
    }
  }
  ctx.putImageData(new ImageData(rgba, raster.width, raster.height), 0, 0);
  return canvas.toDataURL("image/png");
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = url;
  });
}
