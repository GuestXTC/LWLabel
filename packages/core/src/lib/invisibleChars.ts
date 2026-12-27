/** Detection and removal of invisible Unicode characters that often sneak in
 *  from Excel / web copy-paste (zero-width spaces, BOM, bidi controls) and
 *  break printer fields or barcode payloads without being visible on screen. */

const INVISIBLE_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

/** Number of invisible formatting characters in `text`. */
export function invisibleCharCount(text: string): number {
  return text.match(INVISIBLE_CHARS_RE)?.length ?? 0;
}

/** Remove every invisible formatting character, preserving visible text and newlines. */
export function stripInvisibleChars(text: string): string {
  return text.replace(INVISIBLE_CHARS_RE, "");
}