import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTOSAVE_KEY, clearAutosave, countObjects, parseAutosave, readAutosave, writeAutosave } from './autosave';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('autosave snapshot', () => {
  it('round-trips through localStorage', () => {
    expect(writeAutosave('{"pages":[]}', 3, 1700000000000)).toBe(true);
    const snapshot = readAutosave();
    expect(snapshot).toEqual({ v: 1, savedAt: 1700000000000, objects: 3, text: '{"pages":[]}' });
  });

  it('rejects junk, a wrong version and an empty design', () => {
    expect(parseAutosave(null)).toBeNull();
    expect(parseAutosave('not json')).toBeNull();
    expect(parseAutosave('{"v":2,"text":"x","savedAt":1}')).toBeNull();
    expect(parseAutosave('{"v":1,"text":"","savedAt":1}')).toBeNull();
    expect(parseAutosave('{"v":1,"text":"x"}')).toBeNull();
  });

  it('keeps the object count optional and non-negative', () => {
    expect(parseAutosave('{"v":1,"text":"x","savedAt":1}')?.objects).toBe(0);
    expect(parseAutosave('{"v":1,"text":"x","savedAt":1,"objects":-4}')?.objects).toBe(0);
  });

  it('clears the slot', () => {
    writeAutosave('{"pages":[]}', 1);
    clearAutosave();
    expect(readAutosave()).toBeNull();
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
  });

  it('reads and migrates the legacy zplab.autosave key', () => {
    const snapshot = { v: 1, savedAt: 1700000000000, objects: 2, text: '{"pages":[]}' };
    localStorage.setItem('zplab.autosave.v1', JSON.stringify(snapshot));
    expect(readAutosave()).toEqual(snapshot);
    writeAutosave('{"pages":[]}', 2, 1700000000001);
    expect(localStorage.getItem('zplab.autosave.v1')).toBeNull();
    expect(localStorage.getItem(AUTOSAVE_KEY)).not.toBeNull();
  });

  it('swallows a refusing storage instead of breaking editing', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(writeAutosave('{"pages":[]}', 1)).toBe(false);
    expect(readAutosave()).toBeNull();
  });

  it('counts top-level objects across pages', () => {
    expect(countObjects([{ objects: [1, 2] }, { objects: [] }, { objects: [3] }])).toBe(3);
  });
});
