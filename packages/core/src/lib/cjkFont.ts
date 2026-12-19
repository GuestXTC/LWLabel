import type { DeviceFontLabel } from "../types/LabelConfig";
import { resolvePreviewFontName } from "./customFonts";

/** Characters that the printer's built-in Latin/OCR faces do not carry. CJK
 *  punctuation and full-width forms are included because a real Chinese label
 *  almost always mixes them with Han characters. */
const CJK_GLYPH_RE =
  /[\u2E80-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;

export function containsCjk(text: string): boolean {
  return CJK_GLYPH_RE.test(text);
}

export interface CjkFontInput {
  content?: string;
  fontId?: string;
  printerFontName?: string;
}

/** Effective font slot of a text field: field ^A@/^A id, then the label's
 *  default id, then Zebra's power-up font 0. */
export function effectiveFontId(p: CjkFontInput, label: DeviceFontLabel): string {
  return p.fontId || label.defaultFontId || "0";
}

/** Whether the field's emitted printer font may carry CJK glyphs. A direct
 *  ^A@ device font is trusted (the user chose the file); a ^CW alias that maps
 *  to a custom font is trusted; the built-in 0/A-H faces are not. This is a
 *  warning-level diagnosis, never a hard rejection: some regional firmware
 *  maps a built-in slot to a CJK font, which the app cannot see from ZPL. */
export function cjkFontSupported(p: CjkFontInput, label: DeviceFontLabel): boolean {
  if (p.printerFontName) return true;
  const id = effectiveFontId(p, label);
  if (resolvePreviewFontName(label, id) !== undefined) return true;
  // Unmapped aliases and built-in 0/A-H both have no CJK coverage the app can
  // verify from the document.
  return false;
}

/** The diagnostic detail shown in preflight, or null when the field needs no
 *  alert (no CJK content, or an explicit/custom font is selected). */
export function cjkFontIssue(
  p: CjkFontInput & { content?: string },
  label: DeviceFontLabel,
): { font: string; sample: string } | null {
  const content = p.content ?? "";
  if (!containsCjk(content)) return null;
  if (cjkFontSupported(p, label)) return null;
  const font = p.printerFontName ? "" : effectiveFontId(p, label);
  const first = [...content].find((ch) => CJK_GLYPH_RE.test(ch)) ?? "";
  return { font, sample: first };
}

/** Human-readable detail attached to the preflight finding. Kept in core so
 *  canvas and headless report the same text. */
export function cjkFontDetail(issue: { font: string; sample: string }): string {
  const slot = issue.font ? `^A${issue.font}` : "^A";
  return `${slot} has no CJK glyphs ("${issue.sample}"); select a CJK font or use bitmap output`;
}