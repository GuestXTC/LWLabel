/** Label-paper presets offered by the first-run printer setup wizard.
 *
 *  Width/height are the printable label size in millimetres and dpmm the
 *  resolution used for the test page and the optional blank label created on
 *  finish. The defaults are the media sizes most desktop label printers ship
 *  with (50×40 and 100×70 rolls), followed by two common shelf/shipping sizes.
 */
export interface PaperPreset {
  id: string;
  widthMm: number;
  heightMm: number;
  dpmm: number;
}

export const PAPER_PRESETS: readonly PaperPreset[] = [
  { id: "50x40", widthMm: 50, heightMm: 40, dpmm: 8 },
  { id: "100x70", widthMm: 100, heightMm: 70, dpmm: 8 },
  { id: "50x30", widthMm: 50, heightMm: 30, dpmm: 8 },
  { id: "100x60", widthMm: 100, heightMm: 60, dpmm: 8 },
];

export const PAPER_MIN_MM = 10;
export const PAPER_MAX_MM = 300;

/** Decimals a label size accepts; keeps 33.3 from turning into 33.299999. */
export function roundPaperMm(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A typed width/height in millimetres, or null when it is not a usable label side. */
export function parsePaperSide(text: string): number | null {
  const value = Number(text.trim());
  if (!Number.isFinite(value)) return null;
  if (value < PAPER_MIN_MM || value > PAPER_MAX_MM) return null;
  return roundPaperMm(value);
}

/** The preset matching a size, or null for a custom size. */
export function matchPaperPreset(widthMm: number, heightMm: number): PaperPreset | null {
  return (
    PAPER_PRESETS.find(
      (preset) => preset.widthMm === roundPaperMm(widthMm) && preset.heightMm === roundPaperMm(heightMm),
    ) ?? null
  );
}

/** Dots per millimetre for a printer DPI list; 203 dpi (8 dpmm) when the model has none. */
export function dpmmForDpi(dpi: number | undefined): number {
  if (!dpi || !Number.isFinite(dpi) || dpi <= 0) return 8;
  const dpmm = Math.round(dpi / 25.4);
  return dpmm >= 1 ? dpmm : 8;
}
