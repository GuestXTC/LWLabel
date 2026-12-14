/**
 * Variable-image resolution: an image object can follow a data field whose
 * cell names the picture to print (a product photo, a certification mark, a
 * country flag). The field value is matched against a key→imageId table built
 * from the pictures imported into the design. Pure string/table logic; no
 * fetching or caching here (that stays in the image cache).
 */

/** Normalises a cell value or filename into a lookup key: lowercase, without
 *  directory or extension, so "Photos/BOX_A.png", "box_a" and "BOX_A.JPG"
 *  all compare equal. */
export function normalizeImageKey(value: string): string {
  const base = value.split(/[\\/]/).pop() ?? value;
  const noExt = base.replace(/\.[a-z0-9]+$/i, '');
  return noExt.trim().toLowerCase();
}

/** Builds the key→imageId table from imported pictures. Later entries with the
 *  same key keep the first, so import order is stable. */
export function buildImageMap(
  pictures: readonly { name: string; imageId: string }[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const pic of pictures) {
    const key = normalizeImageKey(pic.name);
    if (key && map[key] === undefined) map[key] = pic.imageId;
  }
  return map;
}

/** The imageId a cell value selects, or `fallback` when the value is empty or
 *  no imported picture matches. The fallback is the object's static image. */
export function resolveVariableImageId(
  value: string | undefined,
  map: Readonly<Record<string, string>>,
  fallback: string,
): string {
  if (!value) return fallback;
  const hit = map[normalizeImageKey(value)];
  return hit ?? fallback;
}

/** Structural shape of an image object the resolver needs; keeps this module
 *  free of the full registry type. */
export interface DynamicImageObject {
  type: string;
  props: {
    imageId: string;
    dynamicField?: string;
    imageKeyMap?: Record<string, string>;
  };
}

/** Resolves an image object's dynamicField for one row and returns the same
 *  reference when there is no field or the imageId does not change. */
export function applyDynamicImage<T extends DynamicImageObject>(
  obj: T,
  valueOf: (name: string) => string,
): T {
  const field = obj.props.dynamicField;
  if (!field) return obj;
  const nextId = resolveVariableImageId(
    valueOf(field),
    obj.props.imageKeyMap ?? {},
    obj.props.imageId,
  );
  if (nextId === obj.props.imageId) return obj;
  return { ...obj, props: { ...obj.props, imageId: nextId } };
}
