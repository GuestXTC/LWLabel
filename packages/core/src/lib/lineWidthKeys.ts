/**
 * Single source for the props that carry a stroke weight (dots) on each
 * stroked leaf. Shared by the "unify line width" store action and the
 * properties-panel selector, so the two can never drift apart.
 */
import type { LeafType } from '../registry/leafObject';

/**
 * A filled shape's `thickness` is dormant but stays in step, so unfilling
 * it later shows the same weight as the rest of the label. Table has two
 * weights: the inner grid and the outer frame.
 */
export const LINE_WIDTH_KEYS = {
  box: ['thickness'],
  ellipse: ['thickness'],
  line: ['thickness'],
  shape: ['thickness'],
  vector: ['strokeWidth'],
  table: ['lineWidth', 'outerLineWidth'],
} as const satisfies Partial<Record<LeafType, readonly string[]>>;

/** Leaf types that carry a stroke weight. */
export type LineWidthLeaf = keyof typeof LINE_WIDTH_KEYS;

/** Read the weight keys for a leaf type, or undefined when it has none.
 *  The Partial<Record> view keeps indexing with an arbitrary LeafType
 *  type-safe instead of relying on a raw string map. */
export function lineWidthKeysFor(type: LeafType): readonly string[] | undefined {
  return (LINE_WIDTH_KEYS as Partial<Record<LeafType, readonly string[]>>)[type];
}
