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

/** Visible stand-ins for characters that are otherwise indistinguishable on
 *  screen: plain spaces become `·`, tabs `⇥`, line breaks `↵`, and the control
 *  bytes ZPL cares about (GS / RS / US) get bracketed names. Zero-width and
 *  bidi formatting characters show their code point so a stray copy-paste
 *  character can be spotted immediately. */
export function visualizeInvisible(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (ch === " ") out += "·";
    else if (ch === "\t") out += "⇥";
    else if (ch === "\n") out += "↵\n";
    else if (ch === "\r") out += "␍";
    else if (ch === "\u001d") out += "‹GS›";
    else if (ch === "\u001e") out += "‹RS›";
    else if (ch === "\u001f") out += "‹US›";
    else if (/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/.test(ch)) {
      out += `‹U+${cp.toString(16).toUpperCase().padStart(4, "0")}›`;
    } else out += ch;
  }
  return out;
}