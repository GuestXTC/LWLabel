/**
 * Customizable keyboard shortcuts: a data table of actions with their default
 * bindings, a serialisable binding format ("mod+shift+v"), and a pure matcher.
 * The global handler reads the table so user overrides work everywhere.
 */

export type ShortcutAction =
  | 'undo'
  | 'redo'
  | 'selectAll'
  | 'duplicate'
  | 'copy'
  | 'paste'
  | 'pasteInPlace'
  | 'copyFormat'
  | 'pasteFormat'
  | 'lock'
  | 'unlock'
  | 'group'
  | 'ungroup'
  | 'toggleGrid'
  | 'toggleSnap'
  | 'rotateView';

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  'undo',
  'redo',
  'selectAll',
  'duplicate',
  'copy',
  'paste',
  'pasteInPlace',
  'copyFormat',
  'pasteFormat',
  'lock',
  'unlock',
  'group',
  'ungroup',
  'toggleGrid',
  'toggleSnap',
  'rotateView',
];

/** Actions that fire without a modifier (so they must not clash with typing). */
const BARE_ACTIONS: ReadonlySet<ShortcutAction> = new Set(['toggleGrid', 'toggleSnap', 'rotateView']);

export function isBareAction(action: ShortcutAction): boolean {
  return BARE_ACTIONS.has(action);
}

export interface Binding {
  mod: boolean;
  shift: boolean;
  alt: boolean;
  /** Lowercase single character, or a named key like 'pageup'. */
  key: string;
}

export const DEFAULT_BINDINGS: Readonly<Record<ShortcutAction, Binding>> = {
  undo: { mod: true, shift: false, alt: false, key: 'z' },
  redo: { mod: true, shift: true, alt: false, key: 'z' },
  selectAll: { mod: true, shift: false, alt: false, key: 'a' },
  duplicate: { mod: true, shift: false, alt: false, key: 'd' },
  copy: { mod: true, shift: false, alt: false, key: 'c' },
  paste: { mod: true, shift: false, alt: false, key: 'v' },
  pasteInPlace: { mod: true, shift: true, alt: false, key: 'v' },
  copyFormat: { mod: false, shift: false, alt: true, key: 'c' },
  pasteFormat: { mod: false, shift: false, alt: true, key: 'v' },
  lock: { mod: true, shift: false, alt: false, key: 'l' },
  unlock: { mod: true, shift: true, alt: false, key: 'l' },
  group: { mod: true, shift: false, alt: false, key: 'g' },
  ungroup: { mod: true, shift: true, alt: false, key: 'g' },
  toggleGrid: { mod: false, shift: false, alt: false, key: 'g' },
  toggleSnap: { mod: false, shift: false, alt: false, key: 's' },
  rotateView: { mod: false, shift: false, alt: false, key: 'r' },
};

/** Serialise to the persisted form; "" means the action is unbound. */
export function bindingToString(b: Binding): string {
  const parts: string[] = [];
  if (b.mod) parts.push('mod');
  if (b.shift) parts.push('shift');
  if (b.alt) parts.push('alt');
  parts.push(b.key);
  return parts.join('+');
}

/** Parse a persisted string; malformed input returns null (treated as default). */
export function parseBinding(text: string): Binding | null {
  const parts = text.split('+').map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (parts.length === 0) return null;
  const key = parts[parts.length - 1];
  if (!key) return null;
  const mods = parts.slice(0, -1);
  if (mods.some((m) => m !== 'mod' && m !== 'shift' && m !== 'alt')) return null;
  return {
    mod: mods.includes('mod'),
    shift: mods.includes('shift'),
    alt: mods.includes('alt'),
    key,
  };
}

/** The binding a user actually has for an action. */
export function bindingFor(
  action: ShortcutAction,
  overrides: Readonly<Record<string, string>>,
): Binding {
  const raw = overrides[action];
  const parsed = raw !== undefined ? parseBinding(raw) : null;
  return parsed ?? DEFAULT_BINDINGS[action];
}

/** Does this keystroke match the binding? `mod` folds Ctrl and Cmd together. */
export function bindingMatches(b: Binding, e: { mod: boolean; shift: boolean; alt: boolean; key: string | null }): boolean {
  if (b.key !== e.key) return false;
  return b.mod === e.mod && b.shift === e.shift && b.alt === e.alt;
}

/** Extra keys a default binding also accepts, for muscle memory carried over
 *  from older releases (Ctrl+Y was redo before the table existed). Aliases are
 *  dropped as soon as the user rebinds that action. */
export const ALIAS_BINDINGS: Readonly<Partial<Record<ShortcutAction, readonly Binding[]>>> = {
  redo: [{ mod: true, shift: false, alt: false, key: 'y' }],
};

/**
 * Bare actions are plain letters, so their capitalised form (Shift held) must
 * still fire; a modified binding always has to match Shift exactly.
 */
function matchesAction(
  action: ShortcutAction,
  b: Binding,
  e: { mod: boolean; shift: boolean; alt: boolean; key: string | null },
): boolean {
  if (e.key === null || b.key !== e.key) return false;
  if (b.mod !== e.mod || b.alt !== e.alt) return false;
  if (b.shift === e.shift) return true;
  return isBareAction(action) && !b.shift;
}

/** Which action (if any) a keystroke triggers under the current overrides. */
export function actionFor(
  e: { mod: boolean; shift: boolean; alt: boolean; key: string | null },
  overrides: Readonly<Record<string, string>>,
): ShortcutAction | null {
  if (e.key === null) return null;
  for (const action of SHORTCUT_ACTIONS) {
    const binding = bindingFor(action, overrides);
    if (matchesAction(action, binding, e)) return action;
    if (overrides[action] === undefined) {
      for (const alias of ALIAS_BINDINGS[action] ?? []) {
        if (matchesAction(action, alias, e)) return action;
      }
    }
  }
  return null;
}

/** Two actions must not share a binding; reports the conflicting action. */
export function findConflict(
  action: ShortcutAction,
  binding: Binding,
  overrides: Readonly<Record<string, string>>,
): ShortcutAction | null {
  for (const other of SHORTCUT_ACTIONS) {
    if (other === action) continue;
    if (bindingMatches(bindingFor(other, overrides), binding)) return other;
  }
  return null;
}

/** Human-readable label for a binding ("Ctrl+Shift+V" / "⌘⇧V"). */
export function bindingLabel(binding: Binding, mac: boolean): string {
  const key = binding.key.length === 1 ? binding.key.toUpperCase() : binding.key.replace(/^page/, 'Page ');
  if (mac) return `${binding.mod ? '⌘' : ''}${binding.alt ? '⌥' : ''}${binding.shift ? '⇧' : ''}${key}`;
  const parts: string[] = [];
  if (binding.mod) parts.push('Ctrl');
  if (binding.alt) parts.push('Alt');
  if (binding.shift) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}
