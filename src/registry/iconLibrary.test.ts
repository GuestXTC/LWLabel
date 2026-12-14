import { describe, expect, it } from 'vitest';
import { LIBRARY_ICONS } from './iconLibrary';

describe('icon library', () => {
  it('has a stable, unique set of drawable icons', () => {
    expect(LIBRARY_ICONS.length).toBeGreaterThanOrEqual(20);
    const ids = LIBRARY_ICONS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const icon of LIBRARY_ICONS) {
      expect(icon.d.startsWith('M')).toBe(true);
      expect(icon.en.length).toBeGreaterThan(0);
      expect(icon.zh.length).toBeGreaterThan(0);
    }
  });
});
