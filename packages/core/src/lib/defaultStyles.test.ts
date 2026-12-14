import { describe, expect, it } from 'vitest';
import { defaultStyleProps, hasDefaultStyles } from './defaultStyles';

describe('defaultStyleProps', () => {
  const defaults = { lineThicknessDots: 4, shapeColor: 'B' as const };

  it('maps thickness and color for shape primitives', () => {
    expect(defaultStyleProps('box', defaults)).toMatchObject({ thickness: 4, color: 'B' });
    expect(defaultStyleProps('line', defaults)).toMatchObject({ thickness: 4 });
  });

  it('returns nothing for non-shape types or empty defaults', () => {
    expect(defaultStyleProps('text', defaults)).toEqual({});
    expect(defaultStyleProps('box', undefined)).toEqual({});
    expect(defaultStyleProps('box', {})).toEqual({});
  });

  it('ignores a non-positive thickness', () => {
    expect(defaultStyleProps('box', { lineThicknessDots: 0 })).toEqual({});
  });
});

describe('hasDefaultStyles', () => {
  it('detects any value', () => {
    expect(hasDefaultStyles(undefined)).toBe(false);
    expect(hasDefaultStyles({})).toBe(false);
    expect(hasDefaultStyles({ shapeColor: 'W' })).toBe(true);
  });
});
