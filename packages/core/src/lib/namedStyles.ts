import type { PickedStyle, StyleFamily } from './formatPainter';

/** A saved, named look the user can re-apply to any compatible object.
 *  Same shape as the format painter's pick, plus identity and a label. */
export interface NamedStyle {
  id: string;
  /** User-visible name; trimmed and unique per family. */
  name: string;
  family: StyleFamily;
  values: Record<string, unknown>;
}

export const NAMED_STYLE_NAME_MAX = 40;

/** Trim and cap a typed name; empty becomes null (callers refuse to save). */
export function normalizeStyleName(raw: string): string | null {
  const name = raw.trim().slice(0, NAMED_STYLE_NAME_MAX);
  return name.length > 0 ? name : null;
}

/** Named styles are unique per family (a text look cannot collide with a shape
 *  look of the same name). Case-insensitive so "Body"/"body" don't coexist. */
export function styleNameTaken(
  styles: readonly NamedStyle[],
  family: StyleFamily,
  name: string,
  exceptId?: string,
): boolean {
  const key = name.trim().toLowerCase();
  return styles.some(
    (s) => s.id !== exceptId && s.family === family && s.name.trim().toLowerCase() === key,
  );
}

/** Styles that can apply to a target family. */
export function stylesForFamily(styles: readonly NamedStyle[], family: StyleFamily): NamedStyle[] {
  return styles.filter((s) => s.family === family);
}

/** Convert a painter pick into a saved style. */
export function toNamedStyle(picked: PickedStyle, name: string, id: string): NamedStyle {
  return { id, name: name.trim().slice(0, NAMED_STYLE_NAME_MAX), family: picked.family, values: { ...picked.values } };
}

/** Back to the painter's shape so one apply path serves both. */
export function toPickedStyle(style: NamedStyle): PickedStyle {
  return { family: style.family, values: style.values };
}
