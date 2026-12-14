/**
 * Document-level default styles: shape primitives a label creates (box,
 * ellipse, shape, line) inherit these instead of the registry's built-in
 * defaults, so a designer can make every new border, say, 4 dots black once
 * and not re-set it per object. Pure mapping; the store applies it at object
 * creation and explicit spawn overrides still win.
 */

export type DefaultShapeColor = 'B' | 'W';

export interface DefaultStyles {
  /** Border/line thickness for new shape primitives, in dots. */
  lineThicknessDots?: number;
  /** Mono ink colour for new shape primitives. */
  shapeColor?: DefaultShapeColor;
}

const SHAPE_TYPES: ReadonlySet<string> = new Set(['box', 'ellipse', 'shape', 'line']);

/** The props to merge under a freshly created object's registry defaults.
 *  Returns {} for non-shape types or an empty default set. */
export function defaultStyleProps(
  type: string,
  defaults: DefaultStyles | undefined,
): Record<string, unknown> {
  if (!defaults || !SHAPE_TYPES.has(type)) return {};
  const out: Record<string, unknown> = {};
  if (defaults.lineThicknessDots !== undefined && defaults.lineThicknessDots > 0) {
    out.thickness = Math.max(1, Math.round(defaults.lineThicknessDots));
  }
  if (defaults.shapeColor) out.color = defaults.shapeColor;
  return out;
}

/** True once the default set carries any value, used by the panel to show the
 *  reset control only when needed. */
export function hasDefaultStyles(defaults: DefaultStyles | undefined): boolean {
  return !!defaults && (
    (defaults.lineThicknessDots !== undefined && defaults.lineThicknessDots > 0) ||
    !!defaults.shapeColor
  );
}
