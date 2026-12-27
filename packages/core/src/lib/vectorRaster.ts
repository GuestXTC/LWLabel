/**
 * Rasterises a `vector` icon (one stroked SVG path on a 24×24 grid) to the
 * 1-bit ^GFA payload the printer eats.
 *
 * Same bridge as shapeRaster: the firmware has no stroke-path command, so
 * the canvas paints the path at dot resolution and the bits ship as ^GFA.
 * The allocation, rotation, thresholding and LRU live in ./rasterGfa; this
 * module keeps the icon-grid constants, the path-specific paint and cache
 * key. Browser-only — headless hosts fall back to whatever ^GFA the file
 * already carries, or to the box the emitter substitutes.
 */
import { canvasToGfa, createRasterCanvas, emitDims, makeGfaLru } from './rasterGfa';
import type { ZplRotation } from '../registry/rotation';

/** Side of the square viewBox every library icon is drawn on. */
export const VECTOR_GRID = 24;

/** Stroke weight the icon library draws its tiles at, in grid units. Seeds
 *  the stroke of a freshly inserted icon so it matches the tile. */
export const ICON_STROKE_UNITS = 1.7;

/** `d` plus the upright box and stroke, in dots. */
export interface VectorRasterRequest {
  d: string;
  /** Upright footprint. A quarter turn swaps the emitted axes, not these. */
  width: number;
  height: number;
  strokeWidth: number;
  rotation?: ZplRotation;
  /** Filled path (text outlines) instead of a stroked line icon. */
  fill?: boolean;
}

/** Re-exported under the old name for existing callers/tests. */
export const vectorEmitDims = emitDims;

/** Stroke for a freshly inserted icon of `width` dots: the library tile's
 *  weight carried over to the inserted size, never thinner than one dot. */
export function iconStrokeDots(width: number): number {
  return Math.max(1, Math.round((width * ICON_STROKE_UNITS) / VECTOR_GRID));
}

/** ^GFA for one vector icon, or undefined when no 2D context / Path2D
 *  exists. */
export function vectorGfa(req: VectorRasterRequest): string | undefined {
  if (typeof Path2D === 'undefined') return undefined;
  const rc = createRasterCanvas(req.width, req.height, req.rotation);
  if (!rc) return undefined;
  try {
    const { ctx, uprightW, uprightH } = rc;
    ctx.scale(uprightW / VECTOR_GRID, uprightH / VECTOR_GRID);
    ctx.strokeStyle = '#000000';
    if (req.fill) {
      // Text outlines: solid glyph ink, non-zero winding (matches TrueType).
      ctx.fillStyle = '#000000';
      ctx.fill(new Path2D(req.d));
      return canvasToGfa(rc);
    }
    // Dots → grid units along the x axis, so the stroke keeps the weight
    // the properties panel shows.
    ctx.lineWidth = (Math.max(1, req.strokeWidth) * VECTOR_GRID) / uprightW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(req.d));
    return canvasToGfa(rc);
  } catch {
    return undefined;
  }
}

/** Memoised {@link vectorGfa}: toZPL runs on every keystroke. Keyed on every
 *  prop that changes the bits; capped so a long editing session cannot grow
 *  without bound. */
export const vectorGfaCached = makeGfaLru<VectorRasterRequest>(
  96,
  (req) =>
    `${Math.round(req.width)}x${Math.round(req.height)}|${Math.round(req.strokeWidth)}|${req.rotation ?? 'N'}|${req.fill ? 'f' : 's'}|${req.d}`,
  vectorGfa,
);
