import type { ObjectGroup } from '../types/LabelObject';
import type { PropSpec } from '../types/propSpec';

/**
 * Format painter: a narrow, reversible subset of props that describe how an
 * object looks (never its content, position or size frame). Families keep
 * value domains apart — text `color` is a hex string while shape `color` is a
 * `B`/`W` enum, so style never crosses families. The module is pure: callers
 * resolve each object's group + propSpecs from the registry, keeping this file
 * free of any registry import (and the cycle that would create).
 */
export type StyleFamily = 'text' | 'shape' | 'code1d' | 'code2d' | 'legacy';

export function familyOfGroup(group: ObjectGroup): StyleFamily {
  if (group === 'text') return 'text';
  if (group === 'shape') return 'shape';
  if (group === 'code-1d') return 'code1d';
  if (group === 'code-2d') return 'code2d';
  return 'legacy';
}

/** Style prop keys per family. Per-target propSpecs decide which actually apply. */
const STYLE_KEYS: Record<StyleFamily, readonly string[]> = {
  text: [
    'fontHeight',
    'fontWidth',
    'reverse',
    'bold',
    'color',
    'fontId',
    'printerFontName',
    'blockJustify',
    'blockLineSpacing',
    'blockHangingIndent',
    'blockLines',
    'fpDirection',
    'fpCharGap',
  ],
  shape: ['thickness', 'color', 'filled', 'rounding', 'reverse'],
  code1d: ['reverse'],
  code2d: ['reverse'],
  legacy: ['reverse'],
};

export interface PickedStyle {
  family: StyleFamily;
  values: Record<string, unknown>;
}

/** Pick the supported style props carried by a source leaf's props.
 *  Null when the source has no style worth copying. */
export function pickStyle(
  family: StyleFamily,
  props: Readonly<Record<string, unknown>>,
): PickedStyle | null {
  const values: Record<string, unknown> = {};
  for (const key of STYLE_KEYS[family]) {
    if (Object.hasOwn(props, key) && props[key] !== undefined) {
      values[key] = props[key];
    }
  }
  return Object.keys(values).length > 0 ? { family, values } : null;
}

/** Apply a picked style to one target's props, gated by the target family and
 *  propSpecs. The same props reference comes back when nothing changes, so the
 *  caller can skip no-op history entries. */
export function applyPickedStyle(
  picked: PickedStyle,
  targetFamily: StyleFamily,
  targetSpecs: Readonly<Record<string, PropSpec>>,
  targetProps: Record<string, unknown>,
): Record<string, unknown> {
  if (targetFamily !== picked.family) return targetProps;
  let next: Record<string, unknown> | null = null;
  for (const key of STYLE_KEYS[targetFamily]) {
    if (!Object.hasOwn(targetSpecs, key)) continue; // target type doesn't support this key
    if (!Object.hasOwn(picked.values, key)) continue;
    const value = picked.values[key];
    if (targetProps[key] === value) continue;
    next ??= { ...targetProps };
    next[key] = value;
  }
  return next ?? targetProps;
}

/** Whether a family defines any copyable style (drives menu gating). */
export function familySupportsStyle(family: StyleFamily): boolean {
  return STYLE_KEYS[family].length > 0;
}
