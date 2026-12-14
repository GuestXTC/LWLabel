import type { PropSpecs } from "../types/propSpec";
import type { ObjectTypeCore } from "../types/ObjectType";
import type { LabelObjectBase } from "../types/LabelObject";
import { graphicBoxAnchor, wrapReverse } from "./zplHelpers";
import { layoutPathText } from "../lib/pathTextLayout";

/** Text bent along a circular arc. The printer has no path command, so emit
 *  rasterises the rotated glyphs to a single ^GFA (see app pathTextRaster);
 *  the cache rides on the object, and the headless fallback is an outline. */
export interface PathTextProps {
  content: string;
  fontHeight: number;
  fontWidth?: number;
  fontId?: string;
  radius: number;
  centerX: number;
  centerY: number;
  startAngle: number;
  clockwise: boolean;
  reverse?: boolean;
  /** Canvas / raster-only base ink colour. */
  color?: string;
  /** Last ^GFA raster generated for these props, for emission. */
  _gfaCache?: string;
}

export const PATH_TEXT_PROP_SPECS: PropSpecs<PathTextProps> = {
  content: { type: "string" },
  fontHeight: { type: "number", scale: "dots" },
  fontWidth: { type: "number", scale: "dotsMin0" },
  fontId: { type: "string" },
  radius: { type: "number", scale: "dots" },
  centerX: { type: "number", scale: "dots" },
  centerY: { type: "number", scale: "dots" },
  startAngle: { type: "number", scale: "never" },
  clockwise: { type: "boolean" },
  reverse: { type: "boolean" },
  color: { type: "string" },
  _gfaCache: { type: "string" },
};

/** Raster keys: editing one drops the cached bitmap. */
const RASTER_KEYS = [
  "content",
  "fontHeight",
  "fontWidth",
  "fontId",
  "radius",
  "centerX",
  "centerY",
  "startAngle",
  "clockwise",
] as const;

export function pathTextAnchorBox(
  obj: LabelObjectBase & { props: PathTextProps },
): { x: number; y: number; width: number; height: number } {
  const { content, fontHeight, fontWidth, radius, centerX, centerY, startAngle, clockwise } = obj.props;
  const b = layoutPathText({ content, fontHeight, fontWidth, radius, centerX, centerY, startAngle, clockwise }).bounds;
  return {
    x: obj.x + Math.round(b.x),
    y: obj.y + Math.round(b.y),
    width: Math.round(b.width),
    height: Math.round(b.height),
  };
}

export const pathText: ObjectTypeCore<PathTextProps> = {
  label: "Path Text",
  icon: "PT",
  zplCmd: "^GF",
  group: "text",
  bindable: false,
  propSpecs: PATH_TEXT_PROP_SPECS,
  defaultProps: {
    content: "PATH TEXT",
    fontHeight: 24,
    fontWidth: 0,
    radius: 120,
    centerX: 120,
    centerY: 120,
    startAngle: -130,
    clockwise: true,
  },
  defaultSize: { width: 240, height: 160 },
  anchorBox: pathTextAnchorBox,
  normalizeChanges: (obj, changes) => {
    const props = (changes as { props?: Record<string, unknown> }).props;
    if (!props || !RASTER_KEYS.some((k) => k in props)) return changes;
    if (!obj.props._gfaCache) return changes;
    return { ...changes, props: { ...props, _gfaCache: undefined } } as typeof changes;
  },
  toZPL: (obj) => {
    const p = obj.props;
    const box = pathTextAnchorBox(obj);
    const anchor = graphicBoxAnchor(obj, box);
    const gfa = p._gfaCache;
    if (!gfa) {
      // Headless host with no raster: an outline of the footprint.
      const t = Math.max(1, Math.min(3, Math.min(box.width, box.height)));
      return wrapReverse(p.reverse, `${anchor}^GB${box.width},${box.height},${t},B,0^FS`);
    }
    return wrapReverse(p.reverse, `${anchor}${gfa}^FS`);
  },
};
