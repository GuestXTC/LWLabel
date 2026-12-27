/**
 * Font substitution helpers: inventory the fonts a design references and
 * batch-rewrite them to a substitute (missing font / printer swap).
 *
 * Two reference styles exist across the registries:
 *  - `fontId` (single-character built-in id or ^CW alias)
 *  - `printerFontName` (a `DEVICE:NAME.EXT` / file-name reference)
 *  - rich-text runs carry a per-run `fontId`.
 * The key form `id:<fontId>` / `file:<printerFontName>` matches the text
 * panel's font picker values, so a picker value can be passed straight in.
 */

export interface FontObjectLike {
  id: string;
  type: string;
  props?: Record<string, unknown>;
}

export interface UsedFont {
  key: string;
  label: string;
  count: number;
  objectIds: string[];
}

export interface FontTarget {
  fontId?: string;
  printerFontName?: string;
}

export function fontKeyOf(props: Record<string, unknown> | undefined): string {
  if (!props) return "";
  const fontId = typeof props.fontId === "string" ? props.fontId : "";
  if (fontId) return `id:${fontId}`;
  const file = typeof props.printerFontName === "string" ? props.printerFontName : "";
  return file ? `file:${file}` : "";
}

export function labelOfFontKey(key: string): string {
  if (key.startsWith("id:")) return key.slice(3);
  if (key.startsWith("file:")) return key.slice(5);
  return key;
}

/** Parse a picker value (`id:X` or `file:NAME`) into a props patch. */
export function fontTargetFromKey(key: string): FontTarget {
  if (key.startsWith("id:")) {
    const fontId = key.slice(3);
    return fontId ? { fontId } : {};
  }
  if (key.startsWith("file:")) {
    const printerFontName = key.slice(5);
    return printerFontName ? { printerFontName } : {};
  }
  return {};
}

/** Every font referenced by objects in the list, with usage counts. Rich-text
 *  run fonts are counted per run and listed under the owning object. */
export function collectUsedFonts(objects: readonly FontObjectLike[]): UsedFont[] {
  const map = new Map<string, UsedFont>();
  const bump = (key: string, objectId: string, label?: string) => {
    if (!key) return;
    const cur = map.get(key) ?? { key, label: label ?? labelOfFontKey(key), count: 0, objectIds: [] };
    cur.count += 1;
    if (!cur.objectIds.includes(objectId)) cur.objectIds.push(objectId);
    map.set(key, cur);
  };
  for (const obj of objects) {
    const props = obj.props;
    if (!props) continue;
    const own = fontKeyOf(props);
    if (own) bump(own, obj.id, typeof props.printerFontName === "string" && own.startsWith("file:") ? props.printerFontName : undefined);
    if (obj.type === "richText" && Array.isArray(props.runs)) {
      for (const run of props.runs as { fontId?: unknown }[]) {
        if (typeof run?.fontId === "string" && run.fontId) bump(`id:${run.fontId}`, obj.id);
      }
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/** Props/target patch applying `to` to an object that currently uses `fromKey`.
 *  Returns null when the object does not reference that font. */
export function fontSubstitutionPatch(
  obj: FontObjectLike,
  fromKey: string,
  to: FontTarget,
): { fontId?: string; printerFontName?: string; runs?: unknown[] } | null {
  const props = obj.props;
  if (!props) return null;
  const own = fontKeyOf(props);
  let touched = false;
  const patch: { fontId?: string; printerFontName?: string; runs?: unknown[] } = {};
  if (own === fromKey) {
    patch.fontId = to.fontId;
    patch.printerFontName = to.fontId ? undefined : to.printerFontName;
    touched = true;
  }
  if (obj.type === "richText" && Array.isArray(props.runs) && fromKey.startsWith("id:") && to.fontId) {
    const fromId = fromKey.slice(3);
    const runs = props.runs as { fontId?: string }[];
    if (runs.some((r) => r.fontId === fromId)) {
      patch.runs = runs.map((r) => (r.fontId === fromId ? { ...r, fontId: to.fontId } : r));
      touched = true;
    }
  }
  return touched ? patch : null;
}