import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import type { LabelObjectBase } from '../types/LabelObject';
import { graphicBoxAnchor, wrapReverse, ZPL_COLORS, type ZplColor } from './zplHelpers';
import { effectiveScale } from './transformHelpers';
import { isAxisSwapped, objectRotation, ROTATION_SPEC, type ZplRotation } from './rotation';
import { iconStrokeDots, vectorGfaCached } from '../lib/vectorRaster';

export { VECTOR_GRID, iconStrokeDots } from '../lib/vectorRaster';

/** A built-in library icon as a true vector: one stroked SVG path on a
 *  VECTOR_GRID square, so it stays crisp at any size and its weight and
 *  colour stay editable. The printer has no path command, so emit rasterises
 *  it to ^GFA at dot resolution (see lib/vectorRaster). */
export interface VectorProps {
  /** SVG path data on the 24×24 grid, stroked and never filled. */
  d: string;
  width: number;
  height: number;
  /** Stroke weight in dots. */
  strokeWidth: number;
  /** Ink the mono printer sees: B prints black, W knocks out (^FR). */
  color: ZplColor;
  /** Stroke colour for the canvas and colour-capable raster output (inkjet /
   *  dot-matrix). ZPL is mono, so the label still prints `color`. Undefined
   *  means the printer colour, black by default. */
  strokeColor?: string;
  /** Quarter-turn orientation. width/height stay upright; the printed bitmap
   *  is rasterised rotated and its footprint swaps axes on R/B. */
  rotation: ZplRotation;
  /** Field-level inversion (^LRY wrap), same as box/shape. */
  reverse?: boolean;
  /** Filled glyph outlines (text converted to curves) instead of a stroked
   *  line icon. The filled path keeps the printer free of font dependencies. */
  fill?: boolean;
  /** Last ^GFA generated for these props, for a headless host with no canvas. */
  _gfaCache?: string;
}

export const VECTOR_PROP_SPECS: PropSpecs<VectorProps> = {
  d: { type: 'string' },
  width: { type: 'number', scale: 'dots' },
  height: { type: 'number', scale: 'dots' },
  strokeWidth: { type: 'number', scale: 'dots' },
  color: { type: 'string', values: ZPL_COLORS },
  strokeColor: { type: 'string' },
  rotation: ROTATION_SPEC,
  reverse: { type: 'boolean' },
  fill: { type: 'boolean' },
  _gfaCache: { type: 'string' },
};

/** Props that change the bits; editing one drops the cached payload. */
const RASTER_KEYS = ['d', 'width', 'height', 'strokeWidth', 'rotation', 'fill'] as const;

/** Footprint the field occupies: a quarter turn swaps the upright box. Shared
 *  by the ^GF/^GB anchor and (via objectBounds) the selection math. */
export function vectorAnchorBox(
  obj: LabelObjectBase & { props: VectorProps },
): { x: number; y: number; width: number; height: number } {
  const swap = isAxisSwapped(objectRotation(obj.props));
  return {
    x: obj.x,
    y: obj.y,
    width: swap ? obj.props.height : obj.props.width,
    height: swap ? obj.props.width : obj.props.height,
  };
}

export const vector: ObjectTypeCore<VectorProps> = {
  label: 'Icon',
  icon: '✦',
  // The bytes that print are ^GF; the headless fallback is a ^GB outline.
  zplCmd: '^GF',
  group: 'shape',
  // Only the icon library spawns icons (each with its own path), so the bare
  // type has no palette tile of its own.
  paletteHidden: true,
  propSpecs: VECTOR_PROP_SPECS,
  defaultProps: {
    d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    width: 80,
    height: 80,
    strokeWidth: iconStrokeDots(80),
    color: 'B',
    rotation: 'N',
  },
  defaultSize: { width: 80, height: 80 },

  commitTransform: (obj, ctx) => {
    const { esx, esy } = effectiveScale(obj.props.rotation, ctx);
    return {
      width: Math.max(1, ctx.snap(Math.round(obj.props.width * esx))),
      height: Math.max(1, ctx.snap(Math.round(obj.props.height * esy))),
      // Unlike a box outline, an icon's stroke is part of its drawing: it
      // rides with the resize so a shrunken icon keeps its proportions.
      strokeWidth: Math.max(1, Math.round(obj.props.strokeWidth * Math.min(esx, esy))),
    };
  },

  anchorBox: vectorAnchorBox,

  normalizeChanges: (obj, changes) => {
    const props = (changes as { props?: Record<string, unknown> }).props;
    if (!props || !RASTER_KEYS.some((k) => k in props)) return changes;
    if (!obj.props._gfaCache) return changes;
    return {
      ...changes,
      props: { ...props, _gfaCache: undefined },
    } as typeof changes;
  },

  toZPL: (obj) => {
    const p = obj.props;
    const box = vectorAnchorBox(obj);
    const anchor = graphicBoxAnchor(obj, box);
    const gfa = p._gfaCache ?? vectorGfaCached(p);
    if (!gfa) {
      // Headless host with no cached payload: an outline of the footprint
      // beats a silent no-op. It takes the rotated footprint so the fallback
      // still lands where the icon would.
      const t = Math.max(1, Math.min(p.strokeWidth, Math.min(box.width, box.height)));
      return wrapReverse(p.reverse, `${anchor}^GB${box.width},${box.height},${t},${p.color},0^FS`);
    }
    // ^FR inverts the field so a white icon knocks its strokes out of a dark
    // background, the trick box/shape use via color.
    const invert = p.color === 'W' ? '^FR' : '';
    return wrapReverse(p.reverse, `${anchor}${invert}${gfa}^FS`);
  },
};
