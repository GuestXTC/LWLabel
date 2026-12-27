/** Barcode X-dimension (module width) display helpers.
 *
 *  All barcode module widths are stored in integer printer dots so the ZPL
 *  `^BY` / `^BQ` / `^BX` parameters stay exact. Operators, however, think in
 *  mm or mil (1 mil = 0.0254 mm); this module converts without touching the
 *  stored representation and keeps `dots` as the escape hatch. */

export const BARCODE_X_UNITS = ['dots', 'mm', 'mil'] as const;
export type BarcodeXUnit = (typeof BARCODE_X_UNITS)[number];

export const MIL_MM = 0.0254;
export const MIN_BARCODE_X_DOTS = 1;

export function dotsToMmAt(dots: number, dpmm: number): number {
  return dpmm > 0 ? dots / dpmm : 0;
}

/** Convert stored integer dots to the chosen display unit (unrounded). */
export function xDimensionToUnit(dots: number, dpmm: number, unit: BarcodeXUnit): number {
  if (unit === 'dots') return dots;
  const mm = dotsToMmAt(dots, dpmm);
  return unit === 'mil' ? mm / MIL_MM : mm;
}

/** Convert a value typed in `unit` back to integer dots, clamped to bounds. */
export function xDimensionFromUnit(
  value: number,
  dpmm: number,
  unit: BarcodeXUnit,
  minDots = MIN_BARCODE_X_DOTS,
  maxDots = Number.POSITIVE_INFINITY,
): number | null {
  if (!Number.isFinite(value) || !Number.isFinite(dpmm) || dpmm <= 0) return null;
  const mm = unit === 'dots' ? value / dpmm : unit === 'mil' ? value * MIL_MM : value;
  let dots = Math.round(mm * dpmm);
  if (dots < minDots) dots = minDots;
  if (dots > maxDots) dots = maxDots;
  return dots;
}

/** Compact canonical display string for a stored dots value. */
export function formatXDimension(dots: number, dpmm: number, unit: BarcodeXUnit): string {
  const v = xDimensionToUnit(dots, dpmm, unit);
  if (unit === 'dots') return String(Math.round(v));
  if (!Number.isFinite(v) || dpmm <= 0) return '';
  const digits = unit === 'mil' ? 2 : 3;
  return String(Number(v.toFixed(digits)));
}

export function xDimensionStep(unit: BarcodeXUnit): number {
  if (unit === 'mil') return 1;
  if (unit === 'mm') return 0.05;
  return 1;
}

export function xDimensionUnitLabel(unit: BarcodeXUnit): string {
  return unit === 'dots' ? 'dots' : unit;
}