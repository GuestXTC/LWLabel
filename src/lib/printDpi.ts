import { DPMM_VALUES, type Dpmm } from "@lwlabel/core/types/LabelConfig";

/** Standard thermal head densities a design can be stored in. Printers in the
 *  field report 203/300/600 dpi (occasionally 152/406), so map any reported
 *  dpi to the nearest supported dots-per-mm instead of trusting the raw float. */
export function dpmmForDpi(dpi: number | undefined): Dpmm {
  if (dpi === undefined || !Number.isFinite(dpi) || dpi <= 0) return 8;
  const target = dpi / 25.4;
  return DPMM_VALUES.reduce((best, candidate) =>
    Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best,
  );
}

export function dpiForDpmm(dpmm: number): number {
  return Math.round(dpmm * 25.4);
}

/** True when two head densities share a dot grid after an integer up/down
 *  sample (203→406, 300→600), so no resampling warning is needed. */
export function isIntegerDensityRatio(fromDpi: number, toDpi: number): boolean {
  if (fromDpi <= 0 || toDpi <= 0) return false;
  const ratio = toDpi / fromDpi;
  return Math.abs(ratio - Math.round(ratio)) < 0.02 ||
    Math.abs(1 / ratio - Math.round(1 / ratio)) < 0.02;
}