import { describe, expect, it } from 'vitest';
import { parseViewBox, svgToVectorPath, transformPath } from './svgImport';

describe('parseViewBox', () => {
  it('reads a viewBox', () => {
    expect(parseViewBox('<svg viewBox="0 0 100 50">')).toMatchObject({ width: 100, height: 50 });
  });

  it('falls back to width/height and then the default', () => {
    expect(parseViewBox('<svg width="32" height="32">')).toMatchObject({ width: 32, height: 32 });
    expect(parseViewBox('<svg>')).toMatchObject({ width: 24, height: 24 });
  });
});

describe('transformPath', () => {
  it('scales absolute coordinates with an offset', () => {
    const out = transformPath('M0 0 L24 24', 2, 2, 0, 0);
    expect(out).toContain('M 0 0 L 48 48');
  });

  it('scales relative deltas without offset', () => {
    const out = transformPath('m5 5 l2 2', 2, 2, 100, 100);
    expect(out).toContain('m 10 10 l 4 4');
  });

  it('preserves arc flags while scaling the rest', () => {
    const out = transformPath('A10 10 0 0 1 20 20', 2, 2, 0, 0);
    expect(out).toBe('A 20 20 0 0 1 40 40');
  });

  it('handles H and V', () => {
    expect(transformPath('H10 V5', 2, 2, 0, 0)).toBe('H 20 V 10');
  });
});

describe('svgToVectorPath', () => {
  it('normalises a 100-unit icon onto the 24 grid', () => {
    const out = svgToVectorPath('<svg viewBox="0 0 100 100"><path d="M0 0 L100 100"/></svg>');
    expect(out).toContain('M 0 0 L 24 24');
  });

  it('joins multiple paths and converts line primitives', () => {
    const svg = '<svg viewBox="0 0 24 24"><path d="M0 0 L1 1"/><line x1="0" y1="0" x2="24" y2="24"/></svg>';
    const out = svgToVectorPath(svg);
    expect(out).toContain('M 0 0 L 1 1');
    expect(out).toContain('M 0 0 L 24 24');
  });

  it('returns empty when there is no line art', () => {
    expect(svgToVectorPath('<svg viewBox="0 0 24 24"></svg>')).toBe('');
  });
});
