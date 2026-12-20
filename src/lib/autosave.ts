/**
 * Crash-recovery snapshots of the open design.
 *
 * One slot in `localStorage`: every committed document change rewrites it after
 * a short quiet period, so a force-quit or a renderer crash loses at most a few
 * seconds. Nothing here throws: a disabled or full storage must never break
 * editing, it only costs the safety net.
 */
export const AUTOSAVE_KEY = 'lwlabel.autosave.v1';
const LEGACY_AUTOSAVE_KEY = 'zplab.autosave.v1';

export interface AutosaveSnapshot {
  /** Bumped when the shape changes so an old app never misreads a new file. */
  v: 1;
  savedAt: number;
  /** Top-level objects on the page set, for the banner's summary. */
  objects: number;
  /** `serializeDesign` output, exactly what opening a design file expects. */
  text: string;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Parses a stored payload; junk, a future version or a blank design reads as null. */
export function parseAutosave(raw: string | null | undefined): AutosaveSnapshot | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<AutosaveSnapshot> | null;
    if (!value || value.v !== 1) return null;
    if (typeof value.text !== 'string' || value.text === '') return null;
    if (typeof value.savedAt !== 'number' || !Number.isFinite(value.savedAt)) return null;
    const objects = typeof value.objects === 'number' && value.objects >= 0 ? value.objects : 0;
    return { v: 1, savedAt: value.savedAt, objects, text: value.text };
  } catch {
    return null;
  }
}

export function readAutosave(): AutosaveSnapshot | null {
  try {
    const store = storage();
    if (!store) return null;
    return parseAutosave(store.getItem(AUTOSAVE_KEY)) ?? parseAutosave(store.getItem(LEGACY_AUTOSAVE_KEY));
  } catch {
    return null;
  }
}

/** Writes the slot; false when storage refused (quota, privacy mode). */
export function writeAutosave(text: string, objects: number, now = Date.now()): boolean {
  const store = storage();
  if (!store || text === '') return false;
  try {
    const snapshot: AutosaveSnapshot = { v: 1, savedAt: now, objects, text };
    store.setItem(AUTOSAVE_KEY, JSON.stringify(snapshot));
    store.removeItem(LEGACY_AUTOSAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearAutosave(): void {
  try {
    const store = storage();
    store?.removeItem(AUTOSAVE_KEY);
    store?.removeItem(LEGACY_AUTOSAVE_KEY);
  } catch {
    // A storage that refuses removal is also one that refuses writes; nothing to do.
  }
}

/** Top-level objects across the pages, the number the banner shows. */
export function countObjects(pages: readonly { objects: readonly unknown[] }[]): number {
  return pages.reduce((sum, page) => sum + page.objects.length, 0);
}
