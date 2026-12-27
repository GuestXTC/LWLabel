/** Dots-space integer rectangle (may have fractional edges at arbitrary zoom). */
export interface DotsRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Canvas camera as seen by the object layer. All pixel fields are Konva
 *  screen pixels; `rotation` is the view rotation in degrees around
 *  `(centerX, centerY)`. */
export interface ViewportProjection {
  centerX: number;
  centerY: number;
  rotation: number;
  /** Screen position of model dot (0, 0), in unrotated stage coordinates. */
  offsetX: number;
  offsetY: number;
  /** Screen pixels per millimetre at the current zoom. */
  scale: number;
  dpmm: number;
  /** Visible stage rectangle (the canvas element itself). */
  viewLeft: number;
  viewTop: number;
  viewRight: number;
  viewBottom: number;
  /** Extra screen-pixel guard band so strokes, handles and antialiased edges
   *  never pop at the viewport border. */
  marginPx?: number;
  /** Dots added to the visible range (e.g. shadow / repeat margins). */
  marginDots?: number;
}

export interface CullResult<T> {
  leaves: T[];
  /** Number of leaves skipped because they cannot touch the viewport. */
  culled: number;
  /** Leaves kept because the viewport is at or below the culling threshold. */
  cullingActive: boolean;
}

/** Below this many visible leaves the bookkeeping costs more than drawing the
 *  handful of Konva nodes, and small labels should never change behaviour. */
export const VIEWPORT_CULL_MIN_LEAVES = 200;

/** Guard band around the viewport in screen pixels. Also covers selection
 *  frames, drag shadows and stroke widths that extend past a leaf's model box. */
export const VIEWPORT_CULL_MARGIN_PX = 96;

function inverseRotate(x: number, y: number, cx: number, cy: number, deg: number): { x: number; y: number } {
  if (!deg) return { x, y };
  const rad = (-deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/**
 * Converts the visible stage rectangle into a model-dots axis-aligned range.
 *
 * The object layer is a Konva Group rotated around the label centre, so a
 * screen-aligned viewport becomes a rotated rectangle in group coordinates.
 * Rotating its four corners back and taking their bounding box is an
 * over-estimate of the exact region, which is the safe direction for culling:
 * everything visible is guaranteed to stay inside the result.
 */
export function viewportDotsRect(view: ViewportProjection): DotsRect {
  const margin = Math.max(0, view.marginPx ?? VIEWPORT_CULL_MARGIN_PX);
  const left = view.viewLeft - margin;
  const top = view.viewTop - margin;
  const right = view.viewRight + margin;
  const bottom = view.viewBottom + margin;
  const corners = [
    inverseRotate(left, top, view.centerX, view.centerY, view.rotation),
    inverseRotate(right, top, view.centerX, view.centerY, view.rotation),
    inverseRotate(right, bottom, view.centerX, view.centerY, view.rotation),
    inverseRotate(left, bottom, view.centerX, view.centerY, view.rotation),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  const scale = view.scale > 0 ? view.scale : 1;
  const dpmm = view.dpmm > 0 ? view.dpmm : 1;
  const toDots = (px: number, offset: number): number => ((px - offset) * dpmm) / scale;
  const marginDots = Math.max(0, view.marginDots ?? 0);
  // Screen y grows down and model y grows down, so min/max stay paired after
  // the inverse rotation (which is a rigid transform).
  const x1 = toDots(minX, view.offsetX);
  const x2 = toDots(maxX, view.offsetX);
  const y1 = toDots(minY, view.offsetY);
  const y2 = toDots(maxY, view.offsetY);
  return {
    left: Math.min(x1, x2) - marginDots,
    top: Math.min(y1, y2) - marginDots,
    right: Math.max(x1, x2) + marginDots,
    bottom: Math.max(y1, y2) + marginDots,
  };
}

export interface BoxLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

function intersects(box: BoxLike, rect: DotsRect): boolean {
  return (
    box.x <= rect.right &&
    box.x + box.width >= rect.left &&
    box.y <= rect.bottom &&
    box.y + box.height >= rect.top
  );
}

/**
 * Viewport culling for large labels. A 1000-object document still keeps every
 * object in the store and in geometry lookups; only the Konva nodes that
 * cannot appear on screen are left unmounted, so draw/hit-test work scales
 * with what the user can actually see.
 *
 * `keep` forces nodes to stay mounted even off-screen — the current selection
 * (the Transformer needs its node), the inline editor, or anything being
 * dragged. Nodes without measurable bounds (e.g. malformed zero-size objects)
 * are also kept so an invalid object never silently disappears.
 */
export function cullLeavesToViewport<T extends { id: string }>(
  leaves: readonly T[],
  boxOf: (leaf: T) => BoxLike | null,
  view: ViewportProjection,
  options: {
    keep?: ReadonlySet<string> | ((id: string) => boolean);
    minLeaves?: number;
    active?: boolean;
  } = {},
): CullResult<T> {
  const minLeaves = options.minLeaves ?? VIEWPORT_CULL_MIN_LEAVES;
  if (options.active === false || leaves.length < minLeaves) {
    return { leaves: leaves as T[], culled: 0, cullingActive: false };
  }
  const rect = viewportDotsRect(view);
  const keep = options.keep;
  const isKept = (id: string): boolean => {
    if (keep === undefined) return false;
    if (typeof keep === "function") return keep(id);
    return keep.has(id);
  };
  const visible: T[] = [];
  let culled = 0;
  for (const leaf of leaves) {
    if (isKept(leaf.id)) {
      visible.push(leaf);
      continue;
    }
    const box = boxOf(leaf);
    if (box === null || intersects(box, rect)) visible.push(leaf);
    else culled += 1;
  }
  return { leaves: visible, culled, cullingActive: true };
}