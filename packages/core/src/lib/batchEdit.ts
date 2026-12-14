import type { PropSpec } from '../types/propSpec';

/**
 * Multi-selection batch edits: which numeric geometry props can be written
 * across a mixed selection, and the updates that apply them. Pure — callers
 * resolve each target's propSpecs from the registry, so this file stays free of
 * registry imports.
 *
 * Only width/height are batchable: they are stored as props with a `dots`
 * scale, unlike a leaf's x/y which are plain model coordinates on the node.
 * Anything the target type doesn't declare is skipped rather than invented.
 */
export const BATCH_SIZE_KEYS = ['width', 'height'] as const;
export type BatchSizeKey = (typeof BATCH_SIZE_KEYS)[number];

/** A leaf can take this size key when its type declares it as a number prop. */
export function supportsSizeKey(
  specs: Readonly<Record<string, PropSpec>>,
  key: BatchSizeKey,
): boolean {
  const spec = Object.hasOwn(specs, key) ? specs[key] : undefined;
  return spec?.type === 'number';
}

export interface BatchTarget {
  id: string;
  props: Readonly<Record<string, unknown>>;
  specs: Readonly<Record<string, PropSpec>>;
  /** Locked leaves (own or ancestor) are left untouched. */
  locked: boolean;
}

/** Props patch that sets one size key, or null when the key doesn't apply. */
export function sizeChange(target: BatchTarget, key: BatchSizeKey, dots: number): { props: Record<string, unknown> } | null {
  if (target.locked) return null;
  if (!supportsSizeKey(target.specs, key)) return null;
  const spec = target.specs[key];
  if (spec?.type !== 'number') return null;
  // Honour the wire domain so a batch never writes an unprintable value.
  const min = spec.min ?? 1;
  const max = spec.max ?? Infinity;
  if (!Number.isFinite(dots)) return null;
  const value = Math.min(max, Math.max(min, Math.round(dots)));
  if (value === target.props[key]) return null;
  return { props: { [key]: value } };
}

/** Currently displayed value for a size key: the shared value, or null when
 *  the selection disagrees (so the field can show a mixed state). */
export function sharedSize(targets: readonly BatchTarget[], key: BatchSizeKey): number | null {
  let seen: number | null = null;
  for (const target of targets) {
    if (!supportsSizeKey(target.specs, key)) continue;
    const raw = target.props[key];
    if (typeof raw !== 'number') continue;
    if (seen === null) seen = raw;
    else if (seen !== raw) return null;
  }
  return seen;
}
