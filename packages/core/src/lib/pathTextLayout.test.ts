import { describe, expect, it } from 'vitest';
import { defaultGlyphWidth, layoutPathText, type PathTextShape } from './pathTextLayout';

const base: PathTextShape = {
  content: 'ABC',
  fontHeight: 10,
  fontWidth: 0,
  radius: 100,
  centerX: 50,
  centerY: 60,
  startAngle: -90,
  clockwise: true,
};

describe('defaultGlyphWidth', () => {
  it('uses an explicit positive width, otherwise a fraction of height', () => {
    expect(defaultGlyphWidth(10, 8)).toBe(8);
    expect(defaultGlyphWidth(10, 0)).toBe(6);
    expect(defaultGlyphWidth(10)).toBe(6);
  });
});

describe('layoutPathText', () => {
  it('emits one glyph per code point including spaces', () => {
    const l = layoutPathText({ ...base, content: 'A C' });
    expect(l.glyphs).toHaveLength(3);
    expect(l.glyphs.map((g) => g.ch)).toEqual(['A', ' ', 'C']);
  });

  it('places every glyph on the circle', () => {
    const l = layoutPathText(base);
    for (const g of l.glyphs) {
      const d = Math.hypot(g.x - base.centerX, g.y - base.centerY);
      expect(d).toBeCloseTo(base.radius, 6);
    }
  });

  it('advances the angle monotonically clockwise', () => {
    const l = layoutPathText(base);
    const angles = l.glyphs.map((g) => Math.atan2(g.y - base.centerY, g.x - base.centerX) * 180 / Math.PI);
    expect(angles[1]).toBeGreaterThan(angles[0] ?? 0);
    expect(angles[2]).toBeGreaterThan(angles[1] ?? 0);
  });

  it('decreases angles when counterclockwise', () => {
    const l = layoutPathText({ ...base, clockwise: false });
    const angles = l.glyphs.map((g) => Math.atan2(g.y - base.centerY, g.x - base.centerX) * 180 / Math.PI);
    expect(angles[1]).toBeLessThan(angles[0] ?? 0);
    expect(angles[2]).toBeLessThan(angles[1] ?? 0);
  });

  it('returns a unit box at the centre for empty content', () => {
    const l = layoutPathText({ ...base, content: '' });
    expect(l.glyphs).toHaveLength(0);
    expect(l.bounds).toMatchObject({ x: 50, y: 60, width: 1, height: 1 });
  });

  it('bounds cover the glyphs', () => {
    const l = layoutPathText(base);
    for (const g of l.glyphs) {
      expect(g.x).toBeGreaterThanOrEqual(l.bounds.x);
      expect(g.y).toBeGreaterThanOrEqual(l.bounds.y);
      expect(g.x).toBeLessThanOrEqual(l.bounds.x + l.bounds.width);
      expect(g.y).toBeLessThanOrEqual(l.bounds.y + l.bounds.height);
    }
  });
});
