import {
  gfaFromRaster,
  packMonoBits,
  type MonoRaster,
} from "@lwlabel/core/lib/imageToZpl";
import { blockLineWidthDots } from "@lwlabel/core/lib/zebraTextLayout";
import {
  layoutPathText,
  type PathTextShape,
} from "@lwlabel/core/lib/pathTextLayout";
import type { PathTextProps } from "@lwlabel/core/registry/pathText";

/** Rasterises the rotated glyphs on an offscreen canvas (1 dot = 1 px) and
 *  returns the single ^GFA command. Browser-only; null when there is no
 *  content or no 2d context. The same geometry as the Konva render, so the
 *  printed bitmap matches the screen. */
export function rasterizePathText(p: PathTextProps): string | null {
  if (typeof document === "undefined" || p.content.length === 0) return null;
  const shape: PathTextShape = {
    content: p.content,
    fontHeight: p.fontHeight,
    fontWidth: p.fontWidth,
    radius: p.radius,
    centerX: p.centerX,
    centerY: p.centerY,
    startAngle: p.startAngle,
    clockwise: p.clockwise,
  };
  const measure = (ch: string, fontHeight: number): number =>
    blockLineWidthDots(ch, fontHeight, p.fontWidth ?? 0, p.fontId);
  const { glyphs, bounds } = layoutPathText(shape, measure);
  if (glyphs.length === 0) return null;

  const outW = Math.max(1, Math.round(bounds.width));
  const outH = Math.max(1, Math.round(bounds.height));
  const bytesPerRow = Math.ceil(outW / 8);
  const paddedWidth = bytesPerRow * 8;

  const canvas = document.createElement("canvas");
  canvas.width = paddedWidth;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // White field; ink is drawn in the requested colour (defaults to black).
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, paddedWidth, outH);
  ctx.fillStyle = p.color ?? "#000000";
  ctx.font = `${p.fontHeight}px 'PrintLab ZPL', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const ox = Math.round(bounds.x);
  const oy = Math.round(bounds.y);
  for (const g of glyphs) {
    ctx.save();
    ctx.translate(Math.round(g.x - ox), Math.round(g.y - oy));
    ctx.rotate((g.angle * Math.PI) / 180);
    ctx.fillText(g.ch, 0, 0);
    ctx.restore();
  }

  const pixels = ctx.getImageData(0, 0, paddedWidth, outH).data;
  const raster: MonoRaster = {
    bytes: packMonoBits(pixels, paddedWidth, outH, 128, "none"),
    bytesPerRow,
    paddedWidth,
    widthDots: outW,
    heightDots: outH,
  };
  return gfaFromRaster(raster);
}
