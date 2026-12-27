/** Per-symbol UTF-8 ECI control for QR / DataMatrix fields.
 *
 *  ZPL carries the character set as a printer state command (`^CI`). The
 *  generator already emits a label-wide `^CI28`; when a 2D symbol explicitly
 *  opts into Chinese ECI we re-assert `^CI28` immediately before that symbol's
 *  `^FD`, and when it opts out we temporarily switch to `^CI0` (printer
 *  default) and restore `^CI28` after the field so following objects stay
 *  UTF-8. `undefined` keeps the historical label-wide behaviour untouched. */
export function barcodeEciPrefix(utf8Eci: boolean | undefined): string {
  if (utf8Eci === true) return '^CI28';
  if (utf8Eci === false) return '^CI0';
  return '';
}

export function barcodeEciSuffix(utf8Eci: boolean | undefined): string {
  return utf8Eci === false ? '^CI28' : '';
}