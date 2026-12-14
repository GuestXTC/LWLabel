import { describe, expect, it } from 'vitest';
import { fitFontToBlock } from './text';
import { blockLineWidthDots } from '../lib/zebraTextLayout';

const base = { fontHeight: 60, fontWidth: 0, blockWidth: 120 };

describe('fitFontToBlock', () => {
  it('shrinks until the longest line fits', () => {
    const content = 'WWWWWWWW';
    const before = blockLineWidthDots(content, base.fontHeight, 0, undefined);
    expect(before).toBeGreaterThan(base.blockWidth);
    const fit = fitFontToBlock({ ...base, content });
    expect(fit).not.toBeNull();
    expect(fit!.fontHeight).toBeLessThan(base.fontHeight);
    expect(blockLineWidthDots(content, fit!.fontHeight, fit!.fontWidth, undefined)).toBeLessThanOrEqual(base.blockWidth);
  });

  it('keeps the current size when it already fits', () => {
    expect(fitFontToBlock({ ...base, content: 'AB' })).toEqual({ fontHeight: 60, fontWidth: 0 });
  });

  it('returns null without a block width', () => {
    expect(fitFontToBlock({ ...base, blockWidth: 0, content: 'WWWW' })).toBeNull();
  });

  it('scales a condensed field proportionally', () => {
    const fit = fitFontToBlock({ ...base, fontWidth: 30, content: 'MMMMMMMMMM' });
    expect(fit).not.toBeNull();
    // Condensed: width tracks height at the 30/60 ratio, never back to 0.
    expect(fit!.fontWidth).toBe(Math.max(1, Math.round(fit!.fontHeight * 0.5)));
  });

  it('gives up when even the minimum size overflows', () => {
    expect(fitFontToBlock({ ...base, blockWidth: 3, content: 'WWWW' })).toBeNull();
  });
});
