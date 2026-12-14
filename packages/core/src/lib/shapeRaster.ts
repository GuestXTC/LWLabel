/**
 * Rasterises a `shape` outline to the 1-bit ^GFA payload the printer eats.
 *
 * Shapes are vector-only in the model; the firmware has no polygon command,
 * so the canvas is the one honest bridge. The allocation, rotation,
 * thresholding and LRU live in ./rasterGfa; this module only supplies the
 * shape-specific paint and cache key. Browser-only — headless hosts fall
 * back to whatever ^GFA the file already carries.
 */
import { canvasToGfa, createRasterCanvas, emitDims, makeGfaLru } from './rasterGfa';
import { paintShape, type ShapeKind, type ShapePaintCtx } from './shapeOutline';
import type { ZplRotation } from '../registry/rotation';

export interface ShapeRasterRequest {
  kind: ShapeKind;
  /** Upright footprint. A quarter turn swaps the emitted axes, not these. */
  width: number;
  height: number;
  thickness: number;
  filled: boolean;
  rotation?: ZplRotation;
}

/** Re-exported under the old name for existing callers/tests. */
export const shapeEmitDims = emitDims;

/** ^GFA for one shape, or undefined when no 2D context exists (headless). */
export function shapeGfa(req: ShapeRasterRequest): string | undefined {
  const rc = createRasterCanvas(req.width, req.height, req.rotation);
  if (!rc) return undefined;
  try {
    paintShape(
      rc.ctx as unknown as ShapePaintCtx,
      req.kind,
      rc.uprightW,
      rc.uprightH,
      req.thickness,
      req.filled,
    );
    return canvasToGfa(rc);
  } catch {
    return undefined;
  }
}

/** Memoised {@link shapeGfa}: keyed on every prop that changes the bits;
 *  capped so a long editing session cannot grow without bound. */
export const shapeGfaCached = makeGfaLru<ShapeRasterRequest>(
  96,
  (req) =>
    `${req.kind}|${Math.round(req.width)}x${Math.round(req.height)}|${Math.round(req.thickness)}|${req.filled ? 1 : 0}|${req.rotation ?? 'N'}`,
  shapeGfa,
);
