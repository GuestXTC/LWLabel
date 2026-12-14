/**
 * Vector outlines for the `shape` object type.
 *
 * Every shape is one closed contour in the object's own bounding box
 * (0..width, 0..height). Shapes with a concave cut (moon, ring segments)
 * describe that cut as part of the same contour instead of stacking a second
 * ring on top: a stroked ring pair paints two full outlines, which is exactly
 * the "two ellipses" the moon used to show on the canvas and on paper.
 *
 * The catalogue deliberately mirrors the shape families every office suite
 * offers (boxes, basic shapes, arrows, arcs, polygons, stars and flags)
 * because that is the vocabulary label authors already know.
 */

import type { ZplRotation } from '../registry/rotation';

export const SHAPE_KINDS = [
  // boxes
  'rect',
  'roundRect',
  'bevelRect',
  // basic
  'ellipse',
  'circle',
  'triangle',
  'rightTriangle',
  'downTriangle',
  'diamond',
  'trapezoid',
  'parallelogram',
  'plus',
  'moon',
  'heart',
  'droplet',
  // arrows
  'arrowRight',
  'arrowLeft',
  'arrowUp',
  'arrowDown',
  'arrowLeftRight',
  'arrowUpDown',
  'chevron',
  // arcs
  'arc',
  'pie',
  'chord',
  // polygons
  'pentagon',
  'hexagon',
  'octagon',
  // stars and flags
  'star4',
  'star5',
  'star6',
  'star8',
  'burst12',
  'flag',
  'wave',
] as const;

export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** Minimal canvas surface the tracer needs. Konva's context and a real 2D
 *  context both satisfy it, which keeps one geometry for both renderers. */
export interface ShapePathCtx {
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(
    c1x: number, c1y: number,
    c2x: number, c2y: number,
    x: number, y: number,
  ): void;
  arc(x: number, y: number, radius: number, start: number, end: number, counterclockwise?: boolean): void;
}

/** Adds the fill/stroke surface on top of the path API. */
export interface ShapePaintCtx extends ShapePathCtx {
  save(): void;
  restore(): void;
  clip(): void;
  fill(): void;
  stroke(): void;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineJoin: string;
  lineCap: string;
}

const TAU = Math.PI * 2;
/** Bezier handle length that approximates a quarter circle. */
const KAPPA = 0.5522847498307936;

type Point = readonly [number, number];

function polygon(c: ShapePathCtx, pts: readonly Point[]): void {
  const [first, ...rest] = pts;
  if (!first) return;
  c.moveTo(first[0], first[1]);
  for (const p of rest) c.lineTo(p[0], p[1]);
  c.closePath();
}

/** Clockwise (as drawn) elliptical ring; ccw = true winds the other way so a
 *  non-zero fill punches it out of whichever ring was drawn before. */
function ellipseRing(
  c: ShapePathCtx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ccw = false,
): void {
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  if (!ccw) {
    c.moveTo(cx, cy - ry);
    c.bezierCurveTo(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy);
    c.bezierCurveTo(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry);
    c.bezierCurveTo(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy);
    c.bezierCurveTo(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry);
  } else {
    c.moveTo(cx, cy - ry);
    c.bezierCurveTo(cx - ox, cy - ry, cx - rx, cy - oy, cx - rx, cy);
    c.bezierCurveTo(cx - rx, cy + oy, cx - ox, cy + ry, cx, cy + ry);
    c.bezierCurveTo(cx + ox, cy + ry, cx + rx, cy + oy, cx + rx, cy);
    c.bezierCurveTo(cx + rx, cy - oy, cx + ox, cy - ry, cx, cy - ry);
  }
  c.closePath();
}

/** Elliptical arc from `from` to `to` (radians, canvas convention: +y is
 *  down, so a growing angle sweeps clockwise on screen). The current point is
 *  assumed to sit on the start angle; the caller does the `moveTo`. */
function ellipseArc(
  c: ShapePathCtx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
  ccw = false,
): void {
  let sweep = to - from;
  if (ccw) {
    while (sweep > 0) sweep -= TAU;
  } else {
    while (sweep < 0) sweep += TAU;
  }
  const steps = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
  const step = sweep / steps;
  for (let i = 0; i < steps; i++) {
    const a = from + step * i;
    const b = a + step;
    const k = (4 / 3) * Math.tan(step / 4);
    const x1 = cx + rx * (Math.cos(a) - k * Math.sin(a));
    const y1 = cy + ry * (Math.sin(a) + k * Math.cos(a));
    const x2 = cx + rx * (Math.cos(b) + k * Math.sin(b));
    const y2 = cy + ry * (Math.sin(b) - k * Math.cos(b));
    c.bezierCurveTo(x1, y1, x2, y2, cx + rx * Math.cos(b), cy + ry * Math.sin(b));
  }
}

function roundRect(c: ShapePathCtx, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  const o = radius * KAPPA;
  c.moveTo(radius, 0);
  c.lineTo(w - radius, 0);
  c.bezierCurveTo(w - radius + o, 0, w, radius - o, w, radius);
  c.lineTo(w, h - radius);
  c.bezierCurveTo(w, h - radius + o, w - radius + o, h, w - radius, h);
  c.lineTo(radius, h);
  c.bezierCurveTo(radius - o, h, 0, h - radius + o, 0, h - radius);
  c.lineTo(0, radius);
  c.bezierCurveTo(0, radius - o, radius - o, 0, radius, 0);
  c.closePath();
}

function bevelRect(c: ShapePathCtx, w: number, h: number, cut: number): void {
  const k = Math.max(0, Math.min(cut, w / 2, h / 2));
  polygon(c, [
    [k, 0], [w - k, 0], [w, k], [w, h - k],
    [w - k, h], [k, h], [0, h - k], [0, k],
  ]);
}

/** Regular polygon inscribed in the box, first vertex pointing up. */
function regular(c: ShapePathCtx, w: number, h: number, sides: number, startAngle = -Math.PI / 2): void {
  const cx = w / 2;
  const cy = h / 2;
  const pts: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const a = startAngle + (i * TAU) / sides;
    pts.push([cx + (w / 2) * Math.cos(a), cy + (h / 2) * Math.sin(a)]);
  }
  polygon(c, pts);
}

/** Star with `points` spikes; the inner radius is a fixed fraction so every
 *  spike keeps a printable waist at small sizes. */
function star(c: ShapePathCtx, w: number, h: number, points: number, innerRatio = 0.42): void {
  const cx = w / 2;
  const cy = h / 2;
  const pts: Point[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 === 0 ? 1 : innerRatio;
    pts.push([cx + (w / 2) * k * Math.cos(a), cy + (h / 2) * k * Math.sin(a)]);
  }
  polygon(c, pts);
}

/** Ring segment from `from` to `to` (radians, clockwise in canvas terms). */
function band(
  c: ShapePathCtx,
  w: number,
  h: number,
  from: number,
  to: number,
  thickness: number,
): void {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const innerScale = Math.max(0.05, 1 - thickness / Math.max(1, Math.min(w, h) / 2));
  c.moveTo(cx + rx * Math.cos(from), cy + ry * Math.sin(from));
  c.arc(cx, cy, rx, from, to, false);
  c.arc(cx, cy, rx * innerScale, to, from, true);
  c.closePath();
}

/** Shapes whose thickness is part of the outline rather than a stroke. */
const BAND_SHAPES: ReadonlySet<ShapeKind> = new Set<ShapeKind>(['arc', 'pie', 'chord', 'wave']);

export function isBandShape(kind: ShapeKind): boolean {
  return BAND_SHAPES.has(kind);
}

/**
 * Traces the outline(s) of `kind` into `c`. The caller owns `beginPath()`.
 * `thickness` only reaches the band shapes; everything else gets its line
 * weight from {@link paintShape}'s inward stroke.
 */
export function traceShape(
  c: ShapePathCtx,
  kind: ShapeKind,
  w: number,
  h: number,
  thickness = 3,
): void {
  switch (kind) {
    case 'rect':
      polygon(c, [[0, 0], [w, 0], [w, h], [0, h]]);
      return;
    case 'roundRect':
      roundRect(c, w, h, Math.min(w, h) * 0.16);
      return;
    case 'bevelRect':
      bevelRect(c, w, h, Math.min(w, h) * 0.16);
      return;
    case 'ellipse':
      // Fills the box: resizing it is how an oval is drawn.
      ellipseRing(c, w / 2, h / 2, w / 2, h / 2);
      return;
    case 'circle': {
      // True circle inscribed in the box: resizing keeps it round instead of
      // turning it into the ellipse above.
      const r = Math.min(w, h) / 2;
      ellipseRing(c, w / 2, h / 2, r, r);
      return;
    }
    case 'triangle':
      polygon(c, [[w / 2, 0], [w, h], [0, h]]);
      return;
    case 'rightTriangle':
      polygon(c, [[0, 0], [0, h], [w, h]]);
      return;
    case 'downTriangle':
      polygon(c, [[0, 0], [w, 0], [w / 2, h]]);
      return;
    case 'diamond':
      polygon(c, [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]);
      return;
    case 'trapezoid':
      polygon(c, [[w * 0.22, 0], [w * 0.78, 0], [w, h], [0, h]]);
      return;
    case 'parallelogram':
      polygon(c, [[w * 0.25, 0], [w, 0], [w * 0.75, h], [0, h]]);
      return;
    case 'plus':
      polygon(c, [
        [w * 0.34, 0], [w * 0.66, 0], [w * 0.66, h * 0.34], [w, h * 0.34],
        [w, h * 0.66], [w * 0.66, h * 0.66], [w * 0.66, h], [w * 0.34, h],
        [w * 0.34, h * 0.66], [0, h * 0.66], [0, h * 0.34], [w * 0.34, h * 0.34],
      ]);
      return;
    case 'moon': {
      // One closed contour: the left part of the outer ellipse joined to the
      // facing arc of an equally sized ellipse shifted right by 30%. Two
      // stacked rings turned into two visible ellipses once stroked.
      const cx = w / 2;
      const cy = h / 2;
      const rx = w / 2;
      const ry = h / 2;
      const dx = w * 0.3;
      const cosT = Math.min(0.95, dx / (2 * rx));
      const t = Math.acos(cosT);
      const sinT = Math.sin(t);
      c.moveTo(cx + rx * cosT, cy - ry * sinT);
      // Outer ellipse: top joint -> down the left flank -> bottom joint.
      ellipseArc(c, cx, cy, rx, ry, -t, t - TAU, true);
      // Inner ellipse: bottom joint -> up its left flank -> top joint.
      ellipseArc(c, cx + dx, cy, rx, ry, Math.PI - t, Math.PI + t);
      c.closePath();
      return;
    }
    case 'heart':
      c.moveTo(w / 2, h * 0.96);
      c.bezierCurveTo(w * 0.04, h * 0.62, 0, h * 0.3, w * 0.22, h * 0.13);
      c.bezierCurveTo(w * 0.4, h * 0.01, w * 0.5, h * 0.18, w * 0.5, h * 0.28);
      c.bezierCurveTo(w * 0.5, h * 0.18, w * 0.6, h * 0.01, w * 0.78, h * 0.13);
      c.bezierCurveTo(w, h * 0.3, w * 0.96, h * 0.62, w / 2, h * 0.96);
      c.closePath();
      return;
    case 'droplet':
      c.moveTo(w / 2, 0);
      c.bezierCurveTo(w * 0.78, h * 0.3, w * 0.9, h * 0.5, w * 0.9, h * 0.66);
      c.bezierCurveTo(w * 0.9, h * 0.86, w * 0.72, h, w / 2, h);
      c.bezierCurveTo(w * 0.28, h, w * 0.1, h * 0.86, w * 0.1, h * 0.66);
      c.bezierCurveTo(w * 0.1, h * 0.5, w * 0.22, h * 0.3, w / 2, 0);
      c.closePath();
      return;
    case 'arrowRight':
      polygon(c, [
        [0, h * 0.3], [w * 0.62, h * 0.3], [w * 0.62, 0], [w, h * 0.5],
        [w * 0.62, h], [w * 0.62, h * 0.7], [0, h * 0.7],
      ]);
      return;
    case 'arrowLeft':
      polygon(c, [
        [w, h * 0.3], [w * 0.38, h * 0.3], [w * 0.38, 0], [0, h * 0.5],
        [w * 0.38, h], [w * 0.38, h * 0.7], [w, h * 0.7],
      ]);
      return;
    case 'arrowUp':
      polygon(c, [
        [w * 0.3, h], [w * 0.3, h * 0.38], [0, h * 0.38], [w * 0.5, 0],
        [w, h * 0.38], [w * 0.7, h * 0.38], [w * 0.7, h],
      ]);
      return;
    case 'arrowDown':
      polygon(c, [
        [w * 0.3, 0], [w * 0.3, h * 0.62], [0, h * 0.62], [w * 0.5, h],
        [w, h * 0.62], [w * 0.7, h * 0.62], [w * 0.7, 0],
      ]);
      return;
    case 'arrowLeftRight':
      polygon(c, [
        [0, h * 0.5], [w * 0.22, h * 0.18], [w * 0.22, h * 0.36], [w * 0.78, h * 0.36],
        [w * 0.78, h * 0.18], [w, h * 0.5], [w * 0.78, h * 0.82], [w * 0.78, h * 0.64],
        [w * 0.22, h * 0.64], [w * 0.22, h * 0.82],
      ]);
      return;
    case 'arrowUpDown':
      polygon(c, [
        [w * 0.5, 0], [w * 0.82, h * 0.22], [w * 0.64, h * 0.22], [w * 0.64, h * 0.78],
        [w * 0.82, h * 0.78], [w * 0.5, h], [w * 0.18, h * 0.78], [w * 0.36, h * 0.78],
        [w * 0.36, h * 0.22], [w * 0.18, h * 0.22],
      ]);
      return;
    case 'chevron':
      polygon(c, [
        [0, 0], [w * 0.55, 0], [w, h * 0.5], [w * 0.55, h], [0, h], [w * 0.45, h * 0.5],
      ]);
      return;
    case 'arc':
      // Three-quarter ring opening to the upper right.
      band(c, w, h, Math.PI * 0.75, Math.PI * 0.25 + TAU, thickness);
      return;
    case 'pie':
      // Filled wedge from 12 o'clock to 4 o'clock.
      band(c, w, h, -Math.PI / 2, Math.PI / 3, Math.max(thickness, Math.min(w, h) / 2));
      return;
    case 'chord':
      // Half disc: the upper semicircle closed on its diameter.
      c.moveTo(0, h * 0.55);
      c.arc(w / 2, h * 0.55, w / 2, Math.PI, 0, false);
      c.closePath();
      return;
    case 'pentagon':
      regular(c, w, h, 5);
      return;
    case 'hexagon':
      regular(c, w, h, 6, 0);
      return;
    case 'octagon':
      regular(c, w, h, 8, Math.PI / 8);
      return;
    case 'star4':
      star(c, w, h, 4, 0.38);
      return;
    case 'star5':
      star(c, w, h, 5, 0.42);
      return;
    case 'star6':
      star(c, w, h, 6, 0.5);
      return;
    case 'star8':
      star(c, w, h, 8, 0.52);
      return;
    case 'burst12':
      star(c, w, h, 12, 0.82);
      return;
    case 'flag':
      // Pennant: rectangle with a swallow-tail cut on the right edge.
      polygon(c, [
        [0, 0], [w, 0], [w * 0.72, h * 0.5], [w, h], [0, h],
      ]);
      return;
    case 'wave':
      // Horizontal ribbon: sine top edge, mirrored bottom edge.
      c.moveTo(0, h * 0.32);
      c.bezierCurveTo(w * 0.25, h * 0.02, w * 0.25, h * 0.62, w * 0.5, h * 0.32);
      c.bezierCurveTo(w * 0.75, h * 0.02, w * 0.75, h * 0.62, w, h * 0.32);
      c.lineTo(w, h * 0.68);
      c.bezierCurveTo(w * 0.75, h * 0.98, w * 0.75, h * 0.38, w * 0.5, h * 0.68);
      c.bezierCurveTo(w * 0.25, h * 0.98, w * 0.25, h * 0.38, 0, h * 0.68);
      c.closePath();
      return;
    default:
      // Unknown kind (hand-edited file): an empty trace keeps the canvas and
      // the printer in agreement instead of rendering a surprise blob.
      return;
  }
}

/**
 * Paints one shape. `filled` fills the outline; otherwise the outline is
 * stroked *inward* — the path is clipped to itself and stroked at twice the
 * declared thickness, so the outer half is cut away and the ink stays inside
 * the object's bounding box, matching ^GB's inward extrusion.
 */
export function paintShape(
  c: ShapePaintCtx,
  kind: ShapeKind,
  w: number,
  h: number,
  thickness: number,
  filled: boolean,
  color = '#000000',
): void {
  const t = Math.max(1, thickness);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineJoin = 'miter';
  c.lineCap = 'butt';

  if (filled || isBandShape(kind)) {
    c.beginPath();
    traceShape(c, kind, w, h, t);
    c.fill();
    return;
  }

  c.save();
  c.beginPath();
  traceShape(c, kind, w, h, t);
  c.clip();
  c.beginPath();
  traceShape(c, kind, w, h, t);
  c.lineWidth = t * 2;
  c.stroke();
  c.restore();
}

/** Minimal 2D transform surface the rasteriser needs on top of the path API. */
export interface ShapeTransformCtx {
  translate(x: number, y: number): void;
  rotate(angle: number): void;
}

/**
 * Canvas transform that places an upright w x h outline inside a destW x destH
 * box for a quarter-turn orientation. Same mapping as rotatedGroupTransform
 * on the Konva canvas, and the only way a shape turns: the firmware has no
 * rotate-graphic command, so the bits are baked rotated.
 */
export function applyShapeRotation(
  c: ShapeTransformCtx,
  rotation: ZplRotation,
  destW: number,
  destH: number,
): void {
  switch (rotation) {
    case 'R':
      c.translate(destW, 0);
      c.rotate(Math.PI / 2);
      return;
    case 'I':
      c.translate(destW, destH);
      c.rotate(Math.PI);
      return;
    case 'B':
      c.translate(0, destH);
      c.rotate(-Math.PI / 2);
      return;
    default:
      return;
  }
}
