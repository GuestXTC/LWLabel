import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import { wrapReverse, graphicAnchor, graphicBoxAnchor, sizedAnchorBox, ZPL_COLORS, type ZplColor } from './zplHelpers';
import { commitWidthHeightTransform } from './transformHelpers';

export interface BoxProps {
  width: number;
  height: number;
  thickness: number;
  /** Per-side border widths in dots. Absent falls back to `thickness`; 0 hides that side.
   *  Only applied to outline boxes — a filled box ignores per-side overrides. */
  edgeTop?: number;
  edgeRight?: number;
  edgeBottom?: number;
  edgeLeft?: number;
  filled: boolean;
  color: ZplColor;
  rounding: number;
  reverse?: boolean;
}

/** True when any side carries its own border width (outline boxes only). */
export function hasIndependentBoxEdges(p: Pick<BoxProps, 'edgeTop' | 'edgeRight' | 'edgeBottom' | 'edgeLeft'>): boolean {
  return p.edgeTop !== undefined || p.edgeRight !== undefined || p.edgeBottom !== undefined || p.edgeLeft !== undefined;
}

/** Resolved per-side border widths in dots (>= 0, integer). */
export function boxEdgeWidths(
  p: Pick<BoxProps, 'thickness' | 'edgeTop' | 'edgeRight' | 'edgeBottom' | 'edgeLeft'>,
): { top: number; right: number; bottom: number; left: number } {
  const th = Math.max(0, Math.round(p.thickness));
  const side = (v: number | undefined): number => Math.max(0, Math.round(v ?? th));
  return { top: side(p.edgeTop), right: side(p.edgeRight), bottom: side(p.edgeBottom), left: side(p.edgeLeft) };
}

export const BOX_PROP_SPECS: PropSpecs<BoxProps> = {
  width: { type: 'number', scale: 'dots' },
  height: { type: 'number', scale: 'dots' },
  thickness: { type: 'number', scale: 'dots' },
  edgeTop: { type: 'number', scale: 'dots' },
  edgeRight: { type: 'number', scale: 'dots' },
  edgeBottom: { type: 'number', scale: 'dots' },
  edgeLeft: { type: 'number', scale: 'dots' },
  filled: { type: 'boolean' },
  color: { type: 'string', values: ZPL_COLORS },
  // Not dots: the radius already scales because width and height do.
  rounding: { type: 'number', integer: true, min: 0, max: 8, scale: 'never' },
  reverse: { type: 'boolean' },
};

export const box: ObjectTypeCore<BoxProps> = {
  label: 'Box',
  icon: '□',
  zplCmd: '^GB',
  group: 'shape',
  propSpecs: BOX_PROP_SPECS,
  defaultProps: {
    width: 200,
    height: 100,
    thickness: 3,
    filled: false,
    color: 'B',
    rounding: 0,
  },
  defaultSize: { width: 200, height: 100 },

  commitTransform: commitWidthHeightTransform,

  anchorBox: sizedAnchorBox,

  toZPL: (obj) => {
    const p = obj.props;
    // Per-side border widths: emit four solid ^GB bars (ZPL has no native
    // non-uniform box stroke). Filled boxes and uniform outlines keep the
    // single-field path so existing files round-trip byte-for-byte.
    if (!p.filled && hasIndependentBoxEdges(p)) {
      const e = boxEdgeWidths(p);
      const x = obj.x;
      const y = obj.y;
      const { width: w, height: h } = p;
      const anchor = (ax: number, ay: number, aw: number, ah: number) =>
        graphicAnchor(ax, ay, aw, ah, obj.positionType, obj.fieldJustify);
      let out = '';
      if (e.top > 0 && p.width > 0) {
        out += `${anchor(x, y, w, e.top)}^GB${w},${e.top},${e.top},${p.color},0^FS`;
      }
      if (e.bottom > 0 && p.width > 0) {
        out += `${anchor(x, y + h - e.bottom, w, e.bottom)}^GB${w},${e.bottom},${e.bottom},${p.color},0^FS`;
      }
      if (e.left > 0 && p.height > 0) {
        out += `${anchor(x, y, e.left, h)}^GB${e.left},${h},${e.left},${p.color},0^FS`;
      }
      if (e.right > 0 && p.height > 0) {
        out += `${anchor(x + w - e.right, y, e.right, h)}^GB${e.right},${h},${e.right},${p.color},0^FS`;
      }
      return wrapReverse(p.reverse, out);
    }
    // Emit `thickness` verbatim so a ZPL round-trip is lossless. Only
    // floor it up to `min(w,h)` when the user toggled `filled` but the
    // stored thickness is below the firmware's solid threshold.
    const solidThreshold = Math.min(p.width, p.height);
    const t = p.filled
      ? Math.max(p.thickness, solidThreshold)
      : p.thickness;
    return wrapReverse(
      p.reverse,
      `${graphicBoxAnchor(obj, sizedAnchorBox(obj))}^GB${p.width},${p.height},${t},${p.color},${p.rounding}^FS`,
    );
  },
};
