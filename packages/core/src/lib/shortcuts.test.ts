import { describe, it, expect } from 'vitest';
import {
  ALIAS_BINDINGS,
  DEFAULT_BINDINGS,
  SHORTCUT_ACTIONS,
  actionFor,
  bindingFor,
  bindingLabel,
  bindingMatches,
  bindingToString,
  findConflict,
  isBareAction,
  parseBinding,
} from './shortcuts';

const key = (mod: boolean, shift: boolean, alt: boolean, k: string) => ({ mod, shift, alt, key: k });

describe('bindingToString / parseBinding', () => {
  it('round-trips a modified binding', () => {
    const b = { mod: true, shift: true, alt: false, key: 'v' };
    expect(bindingToString(b)).toBe('mod+shift+v');
    expect(parseBinding(bindingToString(b))).toEqual(b);
  });

  it('round-trips an alt-only binding', () => {
    const b = { mod: false, shift: false, alt: true, key: 'c' };
    expect(bindingToString(b)).toBe('alt+c');
    expect(parseBinding('alt+c')).toEqual(b);
  });

  it('rejects unknown modifier tokens', () => {
    expect(parseBinding('hyper+z')).toBeNull();
  });

  it('rejects an empty string', () => {
    expect(parseBinding('')).toBeNull();
  });
});

describe('bindingFor', () => {
  it('falls back to the default when unset', () => {
    expect(bindingFor('undo', {})).toEqual(DEFAULT_BINDINGS.undo);
  });

  it('uses the override when present', () => {
    expect(bindingFor('undo', { undo: 'alt+z' })).toEqual({ mod: false, shift: false, alt: true, key: 'z' });
  });

  it('ignores a malformed override', () => {
    expect(bindingFor('undo', { undo: 'nonsense+x+y' })).toEqual(DEFAULT_BINDINGS.undo);
  });
});

describe('actionFor', () => {
  it('matches the default undo', () => {
    expect(actionFor(key(true, false, false, 'z'), {})).toBe('undo');
  });

  it('keeps Ctrl+Y as a redo alias while unmodified', () => {
    expect(actionFor(key(true, false, false, 'y'), {})).toBe('redo');
  });

  it('drops the alias once the user rebinds redo', () => {
    expect(actionFor(key(true, false, false, 'y'), { redo: 'alt+r' })).toBeNull();
  });

  it('returns null for an unmatched key', () => {
    expect(actionFor(key(true, false, false, 'q'), {})).toBeNull();
  });

  it('fires a bare action even with Shift held', () => {
    expect(actionFor(key(false, true, false, 'g'), {})).toBe('toggleGrid');
  });

  it('keeps a modified binding shift-exact', () => {
    expect(actionFor(key(true, true, false, 'z'), {})).toBe('redo');
    expect(actionFor(key(true, false, false, 'z'), {})).toBe('undo');
  });

  it('honours a remapped binding', () => {
    expect(actionFor(key(true, true, false, 'v'), { pasteInPlace: 'alt+p' })).toBeNull();
    expect(actionFor(key(false, false, true, 'p'), { pasteInPlace: 'alt+p' })).toBe('pasteInPlace');
  });

  it('never treats a missing key as a match', () => {
    expect(actionFor({ mod: false, shift: false, alt: false, key: null }, {})).toBeNull();
  });

  it('every default binding resolves back to its own action', () => {
    for (const action of SHORTCUT_ACTIONS) {
      expect(actionFor({ ...DEFAULT_BINDINGS[action] }, {})).toBe(action);
    }
  });

  it('has no duplicate default bindings', () => {
    const seen = new Set<string>();
    for (const action of SHORTCUT_ACTIONS) {
      const text = bindingToString(DEFAULT_BINDINGS[action]);
      expect(seen.has(text)).toBe(false);
      seen.add(text);
    }
  });

  it('gives every alias a modifier so it cannot eat typing', () => {
    for (const list of Object.values(ALIAS_BINDINGS)) {
      for (const alias of list ?? []) expect(alias.mod || alias.alt).toBe(true);
    }
  });
});

describe('findConflict', () => {
  it('reports the action already owning the key', () => {
    expect(findConflict('redo', { mod: true, shift: false, alt: false, key: 'z' }, {})).toBe('undo');
  });

  it('returns null for a free key', () => {
    expect(findConflict('redo', { mod: true, shift: false, alt: false, key: 'k' }, {})).toBeNull();
  });
});

describe('isBareAction', () => {
  it('marks only the view toggles as bare', () => {
    expect(isBareAction('toggleGrid')).toBe(true);
    expect(isBareAction('toggleSnap')).toBe(true);
    expect(isBareAction('rotateView')).toBe(true);
    expect(isBareAction('paste')).toBe(false);
  });
});

describe('bindingLabel / bindingMatches', () => {
  it('prints a Windows-style label', () => {
    expect(bindingLabel({ mod: true, shift: true, alt: false, key: 'v' }, false)).toBe('Ctrl+Shift+V');
  });

  it('prints a Mac-style label', () => {
    expect(bindingLabel({ mod: true, shift: false, alt: true, key: 'c' }, true)).toBe('⌘⌥C');
  });

  it('requires an exact modifier set', () => {
    const b = { mod: true, shift: false, alt: false, key: 'c' };
    expect(bindingMatches(b, key(true, false, false, 'c'))).toBe(true);
    expect(bindingMatches(b, key(true, true, false, 'c'))).toBe(false);
  });
});
