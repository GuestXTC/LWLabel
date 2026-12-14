import { describe, expect, it } from 'vitest';
import { parseDesignFile } from './designFile';

const design = (label: Record<string, unknown>): string =>
  JSON.stringify({ schemaVersion: 7, label: { widthMm: 100, heightMm: 70, ...label }, pages: [] });

describe('parseDesignFile label density', () => {
  it('defaults a missing density to 203 dpi instead of rejecting the file', () => {
    const r = parseDesignFile(design({}));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.label.dpmm).toBe(8);
  });

  it('keeps a declared supported density', () => {
    const r = parseDesignFile(design({ dpmm: 12 }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.label.dpmm).toBe(12);
  });
});
