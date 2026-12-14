import { describe, expect, it } from 'vitest';
import { normalizeCrop } from './imageToZpl';

describe('normalizeCrop', () => {
  it('keeps undefined undefined so plain images take the old encode path', () => {
    expect(normalizeCrop(undefined)).toBeUndefined();
    expect(normalizeCrop(null)).toBeUndefined();
  });

  it('clamps a crop into the source', () => {
    expect(normalizeCrop({ x: 0.8, y: 0.9, w: 0.5, h: 0.5 })).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    expect(normalizeCrop({ x: -1, y: -2, w: 2, h: 2 })).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it('keeps a sliver instead of collapsing to zero', () => {
    const crop = normalizeCrop({ x: 0, y: 0, w: 0, h: 0 });
    expect(crop?.w).toBe(0.02);
    expect(crop?.h).toBe(0.02);
  });

  it('reads NaN as the full axis', () => {
    expect(normalizeCrop({ x: Number.NaN, y: Number.NaN, w: Number.NaN, h: Number.NaN })).toEqual({
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    });
  });
});
