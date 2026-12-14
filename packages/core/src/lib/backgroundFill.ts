/**
 * Label-level background: a full-label solid fill that renders behind every
 * object. The canvas shows the chosen hex colour; a mono ZPL printer can only
 * lay down ink or leave paper, so a dark colour emits one solid ^GB box and
 * light/white colours emit nothing (they are paper). A separate print toggle
 * lets the backdrop be canvas-only.
 */

export interface BackgroundLabel {
  backgroundColor?: string;
  /** When explicitly false the background never reaches the wire. */
  backgroundPrint?: boolean;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parses #rgb / #rrggbb; returns null for anything else or named colours. */
export function hexToRgb(hex: string): Rgb | null {
  const value = hex.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(value);
  if (short) {
    const digits = short[1] ?? '';
    const d0 = digits[0] ?? '0';
    const d1 = digits[1] ?? '0';
    const d2 = digits[2] ?? '0';
    return {
      r: parseInt(d0 + d0, 16),
      g: parseInt(d1 + d1, 16),
      b: parseInt(d2 + d2, 16),
    };
  }
  const full = /^#([0-9a-f]{6})$/i.exec(value);
  if (!full) return null;
  const digits = full[1] ?? '';
  return {
    r: parseInt(digits.slice(0, 2), 16),
    g: parseInt(digits.slice(2, 4), 16),
    b: parseInt(digits.slice(4, 6), 16),
  };
}

/** Relative luminance (Rec. 601); above 0.5 reads as paper/light. */
export function isDarkColor(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance <= 0.5;
}

/** The solid-fill ^GB box for a dark printable background, else null. Anchored
 *  at the physical origin so it ignores ^LH/^LT shifts. */
export function backgroundFillZpl(
  label: BackgroundLabel,
  widthDots: number,
  heightDots: number,
): string | null {
  if (label.backgroundPrint === false) return null;
  const color = label.backgroundColor;
  if (!color || !isDarkColor(color)) return null;
  // Thickness equal to the height fills the whole rectangle solid.
  return `^FO0,0^GB${widthDots},${heightDots},${heightDots},B^FS`;
}
