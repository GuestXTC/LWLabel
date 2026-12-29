/**
 * Extended Code 39 (Full ASCII Code 39) encoder.
 *
 * Code 39's base character set only covers digits, upper-case letters and
 * `- . space $ / + %`. Extended Code 39 encodes every ASCII byte 0-127 as a
 * pair of base characters from the standard table, so a printer running plain
 * `^B3`/Code 39 firmware can carry the full ASCII range without a native
 * "extended mode" flag. Characters outside ASCII are left untouched so the
 * encoder / preflight can report them.
 */
const BASE = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";

export function encodeCode39FullAsciiChar(code: number): string | null {
  if (code < 0 || code > 127) return null;
  const ch = String.fromCharCode(code);
  // Base Code 39 characters already have a single-character symbol; never
  // escape them into pairs in Extended mode.
  if (BASE.includes(ch)) return ch;
  if (code === 0) return "%U";
  if (code >= 1 && code <= 26) return `$${String.fromCharCode(64 + code)}`;
  if (code >= 27 && code <= 31) return `%${String.fromCharCode(65 + code - 27)}`;
  if (code === 32) return " ";
  if (code >= 33 && code <= 47) return `/${String.fromCharCode(65 + code - 33)}`;
  if (code >= 48 && code <= 57) return String.fromCharCode(code);
  if (code === 58) return "/Z";
  if (code >= 59 && code <= 63) return `%${String.fromCharCode(70 + code - 59)}`;
  if (code === 64) return "%V";
  if (code >= 65 && code <= 90) return String.fromCharCode(code);
  if (code >= 91 && code <= 95) return `%${String.fromCharCode(75 + code - 91)}`;
  if (code === 96) return "%W";
  if (code >= 97 && code <= 122) return `+${String.fromCharCode(65 + code - 97)}`;
  return `%${String.fromCharCode(80 + code - 123)}`;
}

/** Encode text for a Code 39 symbol in Full ASCII mode. */
export function encodeCode39FullAscii(content: string): string {
  let out = "";
  for (const ch of content) {
    const code = ch.codePointAt(0) ?? 0;
    out += encodeCode39FullAsciiChar(code) ?? ch;
  }
  return out;
}

/** True when every character can be represented by Extended Code 39. */
export function isCode39FullAsciiEncodable(content: string): boolean {
  for (const ch of content) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 127) return false;
  }
  return true;
}

/** Exported for tests / documentation: the unextended Code 39 charset. */
export const CODE39_BASE_CHARSET = BASE;
