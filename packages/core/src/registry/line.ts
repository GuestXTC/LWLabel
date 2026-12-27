import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import { wrapReverse, graphicBoxAnchor, ZPL_COLORS, type ZplColor } from './zplHelpers';
import type { LabelObjectBase } from '../types/LabelObject';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;

export interface LineProps {
  /** Angle in degrees, 0 = rightward horizontal, clockwise positive (screen coords). */
  angle: number;
  length: number;
  thickness: number;
  color: ZplColor;
  reverse?: boolean;
  /** Stroke pattern. Absent reads as solid. Dashed/dotted are emitted as a
   *  sequence of native ^GB/^GD segments so they print on every ZPL firmware. */
  lineStyle?: LineStyle;
  /** Dash/dot length in dots (defaults derive from thickness). */
  dashLength?: number;
  /** Gap between dashes/dots in dots (defaults derive from thickness). */
  gapLength?: number;
}

/** Dash/gap pattern for a line, or null for a solid line. */
export function lineDashPattern(
  p: Pick<LineProps, 'thickness' | 'lineStyle' | 'dashLength' | 'gapLength'>,
): { dash: number; gap: number } | null {
  const style = p.lineStyle ?? 'solid';
  if (style === 'solid') return null;
  const t = Math.max(1, Math.round(p.thickness));
  const fallbackDash = style === 'dotted' ? t : Math.max(6, t * 3);
  const fallbackGap = style === 'dotted' ? Math.max(2, t * 2) : Math.max(4, t * 2);
  const dash = Math.max(1, Math.round(p.dashLength ?? fallbackDash));
  const gap = Math.max(1, Math.round(p.gapLength ?? fallbackGap));
  return { dash, gap };
}

/** Smallest angular distance between two angles in degrees, accounting
 *  for the ±180° wrap. Returns a value in [0, 180]. */
function angleDistance(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * Pick a target stored-angle for the clicked orientation.
 *
 * The two `screenAngles` are converted to label-space by subtracting the
 * current view rotation. If the line's current angle already matches one
 * of those candidates exactly, we flip to the other (lets the user click
 * the same orientation button twice to reverse the line's direction).
 * Otherwise, the candidate closer to the current angle wins so the line
 * keeps its rough direction.
 */
export function pickAngle(
  currentAngle: number,
  screenAngles: readonly [number, number],
  viewRotation: number,
): number {
  const a = screenAngles[0] - viewRotation;
  const b = screenAngles[1] - viewRotation;
  // angleDistance (not strict ===) so equivalent-but-differently-normalised
  // values like 90° and -270° still trigger the flip-on-second-click path.
  const distA = angleDistance(currentAngle, a);
  const distB = angleDistance(currentAngle, b);
  if (distA < 0.5) return b;
  if (distB < 0.5) return a;
  return distA <= distB ? a : b;
}

/** Axis-aligned lines emit a thin `^GB` box; diagonals emit `^GD`. Single
 *  source for the panel field badges and the properties header command badge. */
export function lineZplCmd(angle: number): '^GB' | '^GD' {
  const norm = ((angle % 180) + 180) % 180;
  return norm === 0 || norm === 90 ? '^GB' : '^GD';
}

/** Spec p.210 and p.213 range for every ^GB and ^GD dimension. */
export const LINE_DOTS_RANGE = { min: 1, max: 32000 } as const;

/** ^GB promotes a thicker band to a block, see gbPromotedSize. ^GD takes any thickness. */
export function lineThicknessMax(angle: number, length: number): number {
  return lineZplCmd(angle) === '^GB' ? Math.min(length, LINE_DOTS_RANGE.max) : LINE_DOTS_RANGE.max;
}

const normalizedAngle = (angle: number): number => ((angle % 360) + 360) % 360;

/** The ^GB or ^GD box a line emits. The line's x/y is an endpoint, so the box starts left of it at 180
 *  and above it at 270. A diagonal's box takes the rounded run the ^GD draws. */
export function lineAnchorBox(obj: LabelObjectBase & { props: LineProps }): { x: number; y: number; width: number; height: number } {
  const { length: l, thickness: t } = obj.props;
  const a = normalizedAngle(obj.props.angle);
  if (lineZplCmd(a) === '^GB') {
    return a % 180 === 0
      ? { x: a === 180 ? obj.x - l : obj.x, y: obj.y, width: l, height: t }
      : { x: obj.x, y: a === 270 ? obj.y - l : obj.y, width: t, height: l };
  }
  const rad = (a * Math.PI) / 180;
  const dx = Math.round(l * Math.cos(rad));
  const dy = Math.round(l * Math.sin(rad));
  return {
    x: obj.x + Math.min(dx, 0),
    y: obj.y + Math.min(dy, 0),
    width: Math.max(1, Math.abs(dx)),
    height: Math.max(1, Math.abs(dy)),
  };
}

export const LINE_PROP_SPECS: PropSpecs<LineProps> = {
  angle: { type: 'number', min: -359, max: 359, scale: 'never' },
  length: { type: 'number', integer: true, ...LINE_DOTS_RANGE, scale: 'dots' },
  thickness: { type: 'number', integer: true, ...LINE_DOTS_RANGE, scale: 'dots' },
  color: { type: 'string', values: ZPL_COLORS },
  reverse: { type: 'boolean' },
  lineStyle: { type: 'string', values: LINE_STYLES },
  dashLength: { type: 'number', integer: true, ...LINE_DOTS_RANGE, scale: 'dots' },
  gapLength: { type: 'number', integer: true, ...LINE_DOTS_RANGE, scale: 'dots' },
};

export const line: ObjectTypeCore<LineProps> = {
  label: 'Line',
  icon: '—',
  zplCmd: '^GB',
  zplCmdFor: (obj) => lineZplCmd(obj.props.angle),
  group: 'shape',
  propSpecs: LINE_PROP_SPECS,
  defaultProps: {
    angle: 0,
    length: 200,
    thickness: 3,
    color: 'B',
  },
  defaultSize: { width: 200, height: 3 },

  // A rotation can turn ^GD into ^GB, so an angle edit can cap the thickness.
  normalizeChanges: (obj, changes) => {
    const next = changes.props as Partial<LineProps> | undefined;
    const touchesGeometry = next?.length !== undefined || next?.thickness !== undefined || next?.angle !== undefined;
    if (!next || !touchesGeometry) return changes;
    const rawLength = next.length ?? obj.props.length;
    if (!Number.isFinite(rawLength)) return changes;
    const length = Math.min(Math.max(rawLength, LINE_DOTS_RANGE.min), LINE_DOTS_RANGE.max);
    const max = lineThicknessMax(next.angle ?? obj.props.angle, length);
    const thickness = next.thickness ?? obj.props.thickness;
    let props = next;
    if (next.length !== undefined && next.length !== length) props = { ...props, length };
    if (thickness > max) props = { ...props, thickness: max };
    return props === next ? changes : { ...changes, props };
  },

  anchorBox: lineAnchorBox,

  toZPL: (obj) => {
    const p = obj.props;
    const emitSolid = (seg: LabelObjectBase & { props: LineProps }): string => {
      const bp = seg.props;
      const box = lineAnchorBox(seg);
      const anchor = graphicBoxAnchor(seg, box);
      if (lineZplCmd(bp.angle) === '^GB') {
        return wrapReverse(bp.reverse, `${anchor}^GB${box.width},${box.height},${bp.thickness},${bp.color},0^FS`);
      }
      const rad = (normalizedAngle(bp.angle) * Math.PI) / 180;
      const orientation = Math.cos(rad) * Math.sin(rad) >= 0 ? 'L' : 'R';
      return wrapReverse(bp.reverse, `${anchor}^GD${box.width},${box.height},${bp.thickness},${bp.color},${orientation}^FS`);
    };
    const pattern = lineDashPattern(p);
    if (!pattern) return emitSolid(obj);
    const step = pattern.dash + pattern.gap;
    const count = Math.ceil(p.length / step);
    // A pathological length/pattern pair would flood the ZPL stream; fall back
    // to a solid stroke rather than emit thousands of fields.
    if (count > 4000) return emitSolid(obj);
    const rad = (normalizedAngle(p.angle) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let out = '';
    for (let i = 0; i < count; i++) {
      const pos = i * step;
      const segLen = Math.min(pattern.dash, p.length - pos);
      if (segLen < 1) break;
      const seg = {
        ...obj,
        x: Math.round(obj.x + pos * cos),
        y: Math.round(obj.y + pos * sin),
        props: { ...p, length: segLen },
      } as LabelObjectBase & { props: LineProps };
      out += emitSolid(seg);
    }
    return out;
  },
};
