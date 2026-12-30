import { dotsToMm } from './coordinates';

export type Unit = 'mm' | 'cm' | 'in' | 'pt' | 'dots';

export function mmToUnit(mm: number, unit: Unit, dpmm = 8): number {
  if (unit === 'cm') return Math.round((mm / 10) * 100) / 100;
  if (unit === 'in') return Math.round((mm / 25.4) * 1000) / 1000;
  if (unit === 'pt') return Math.round(mm * 72 / 25.4 * 100) / 100;
  if (unit === 'dots') return Math.round(mm * dpmm);
  return Math.round(mm * 10) / 10;
}

export function unitToMm(value: number, unit: Unit, dpmm = 8): number {
  if (unit === 'cm') return value * 10;
  if (unit === 'in') return value * 25.4;
  if (unit === 'pt') return value * 25.4 / 72;
  if (unit === 'dots') return value / dpmm;
  return value;
}

/** Unrounded mm→unit; mmToUnit's input-field rounding is too coarse for
 *  sub-millimetre values (barcode modules). */
export function mmToUnitExact(mm: number, unit: Unit, dpmm = 8): number {
  if (unit === 'cm') return mm / 10;
  if (unit === 'in') return mm / 25.4;
  if (unit === 'pt') return mm * 72 / 25.4;
  if (unit === 'dots') return mm * dpmm;
  return mm;
}

/** A dots length as the panels show it, rounded like the inputs. */
export function dotsToUnit(dots: number, dpmm: number, unit: Unit): number {
  if (unit === 'dots') return dots;
  return mmToUnit(dotsToMm(dots, dpmm), unit, dpmm);
}

export function unitLabel(unit: Unit): string {
  return unit === 'dots' ? 'dots' : unit;
}

export function unitStep(unit: Unit): number {
  if (unit === 'cm') return 0.1;
  if (unit === 'in') return 0.01;
  if (unit === 'pt' || unit === 'dots') return 1;
  return 0.5;
}

/** Tick spacing for ruler, returned in mm. */
export function rulerTicksMm(scalePxPerMm: number, unit: Unit, dpmm = 8): { major: number; minor: number } {
  if (unit === 'in') {
    if (scalePxPerMm >= 10) return { major: 25.4 / 4, minor: 25.4 / 8 };
    if (scalePxPerMm >= 5)  return { major: 25.4 / 2, minor: 25.4 / 4 };
    return                         { major: 25.4,      minor: 25.4 / 2 };
  }
  if (unit === 'pt') {
    const ptMm = 25.4 / 72;
    if (scalePxPerMm >= 20) return { major: 10 * ptMm, minor: 5 * ptMm };
    if (scalePxPerMm >= 5)  return { major: 36 * ptMm, minor: 18 * ptMm };
    return { major: 72 * ptMm, minor: 36 * ptMm };
  }
  if (unit === 'dots') {
    const d = 1 / dpmm;
    if (scalePxPerMm >= 20) return { major: 10 * d, minor: 5 * d };
    if (scalePxPerMm >= 5)  return { major: 40 * d, minor: 20 * d };
    return { major: 80 * d, minor: 40 * d };
  }
  if (unit === 'cm') {
    if (scalePxPerMm >= 10) return { major: 5,  minor: 1  };
    if (scalePxPerMm >= 5)  return { major: 10, minor: 5  };
    return                         { major: 20, minor: 10 };
  }
  if (scalePxPerMm >= 10) return { major: 5,  minor: 1  };
  if (scalePxPerMm >= 5)  return { major: 10, minor: 5  };
  return                         { major: 20, minor: 10 };
}

export const SNAP_OPTIONS: Record<Unit, { label: string; mm: number }[]> = {
  mm: [
    { label: '0.1 mm', mm: 0.1 },
    { label: '0.5 mm', mm: 0.5 },
    { label: '1 mm',   mm: 1 },
    { label: '2 mm',   mm: 2 },
    { label: '5 mm',   mm: 5 },
  ],
  cm: [
    { label: '0.1 cm', mm: 1 },
    { label: '0.5 cm', mm: 5 },
    { label: '1 cm',   mm: 10 },
    { label: '2 cm',   mm: 20 },
    { label: '5 cm',   mm: 50 },
  ],
  in: [
    { label: '1/16"', mm: 25.4 / 16 },
    { label: '1/8"',  mm: 25.4 / 8 },
    { label: '1/4"',  mm: 25.4 / 4 },
    { label: '1/2"',  mm: 25.4 / 2 },
    { label: '1"',    mm: 25.4 },
  ],
  pt: [
    { label: '1 pt',  mm: 25.4 / 72 },
    { label: '6 pt',  mm: 6 * 25.4 / 72 },
    { label: '12 pt', mm: 12 * 25.4 / 72 },
    { label: '24 pt', mm: 24 * 25.4 / 72 },
  ],
  dots: [
    { label: '1 dot',  mm: 1 / 8 },
    { label: '2 dots', mm: 2 / 8 },
    { label: '4 dots', mm: 4 / 8 },
    { label: '8 dots', mm: 1 },
  ],
};

export const SNAP_DEFAULT_MM: Record<Unit, number> = {
  mm: 1,
  cm: 5,
  in: 25.4 / 4,
  pt: 6 * 25.4 / 72,
  dots: 1 / 8,
};

/** Format a mm value as a ruler label in the current unit. */
export function rulerLabel(mm: number, unit: Unit, dpmm = 8): string {
  if (unit === 'in') {
    return (Math.round(mm / 25.4 * 100) / 100).toString();
  }
  if (unit === 'pt') return String(Math.round(mm / (25.4 / 72)));
  if (unit === 'dots') return String(Math.round(mm * dpmm));
  if (unit === 'cm') return String(Math.round(mm / 10 * 10) / 10);
  return mm.toString();
}
