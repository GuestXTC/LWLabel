/**
 * Shared scaffolding for the canvas→^GFA rasterisers (shape outlines and
 * vector icons). The firmware has no path/polygon command, so both paint on
 * a canvas at dot resolution, threshold the pixels and ship 1-bit bits.
 * Browser-only by nature: callers fall back to a cached ^GFA or a ^GB
 * outline on a headless host.
 */
import { gfaFromRaster, packMonoBits } from './imageToZpl';
import { applyShapeRotation } from './shapeOutline';
import { isAxisSwapped, type ZplRotation } from '../registry/rotation';

/** Decode threshold for a black-on-white paint: lum below this prints a dot.
 *  The stroke is pure black, so the value only guards the anti-aliased edge
 *  from haloing. */
export const RASTER_THRESHOLD = 128;

/** Emitted footprint: upright except on a quarter turn, which swaps the axes.
 *  Mirrors the anchor boxes and the object-bounds math. */
export function emitDims(
  width: number,
  height: number,
  rotation: ZplRotation = 'N',
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  return isAxisSwapped(rotation) ? { width: h, height: w } : { width: w, height: h };
}

export interface RasterCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Rotated footprint the canvas is allocated at (the printed size). */
  width: number;
  height: number;
  /** Upright rounded dimensions, for the painter's own transforms. */
  uprightW: number;
  uprightH: number;
  bytesPerRow: number;
  paddedWidth: number;
}

/** Allocate a white canvas at the (possibly axis-swapped) footprint and set
 *  up the rotation transform. Undefined on headless hosts or stub 2D
 *  contexts (some DOM shims hand one out without the drawing methods). */
export function createRasterCanvas(
  widthDots: number,
  heightDots: number,
  rotation: ZplRotation = 'N',
): RasterCanvas | undefined {
  if (typeof document === 'undefined') return undefined;
  const rotationNorm = rotation ?? 'N';
  const uprightW = Math.max(1, Math.round(widthDots));
  const uprightH = Math.max(1, Math.round(heightDots));
  const { width, height } = emitDims(widthDots, heightDots, rotationNorm);
  const bytesPerRow = Math.ceil(width / 8);
  const paddedWidth = bytesPerRow * 8;

  const canvas = document.createElement('canvas');
  canvas.width = paddedWidth;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.save !== 'function') return undefined;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, paddedWidth, height);
  ctx.save();
  applyShapeRotation(ctx, rotationNorm, width, height);
  return { canvas, ctx, width, height, uprightW, uprightH, bytesPerRow, paddedWidth };
}

/** Balance the transform, then threshold the painted canvas and encode it
 *  as ^GFA. Callers keep the try/catch so a paint failure degrades to
 *  their fallback instead of crashing an emit. */
export function canvasToGfa(rc: RasterCanvas): string {
  const { ctx, canvas, width, height, paddedWidth, bytesPerRow } = rc;
  ctx.restore();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return gfaFromRaster({
    bytes: packMonoBits(pixels, paddedWidth, height, RASTER_THRESHOLD),
    bytesPerRow,
    paddedWidth,
    widthDots: width,
    heightDots: height,
  });
}

/** Bounded LRU factory for the memoised rasterisers: toZPL runs on every
 *  keystroke, and repainting is cheap but not free. An undefined compute
 *  (headless) is not cached, so a later browser call still rasterises. */
export function makeGfaLru<T>(
  limit: number,
  keyFn: (req: T) => string,
  compute: (req: T) => string | undefined,
): (req: T) => string | undefined {
  const cache = new Map<string, string>();
  return (req: T) => {
    const key = keyFn(req);
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const gfa = compute(req);
    if (gfa === undefined) return undefined;
    if (cache.size >= limit) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, gfa);
    return gfa;
  };
}
