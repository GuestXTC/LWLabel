const GS1_YEAR_WINDOW_STORAGE_KEY = "lwlabel.gs1.yearWindow";

export function readStoredGs1YearWindow(): Gs1YearWindow {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(GS1_YEAR_WINDOW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Gs1YearWindow;
    if (!parsed || typeof parsed !== "object") return {};
    return {
      ...(typeof parsed.referenceYear === "number" ? { referenceYear: parsed.referenceYear } : {}),
      ...(typeof parsed.pastYears === "number" ? { pastYears: parsed.pastYears } : {}),
      ...(typeof parsed.futureYears === "number" ? { futureYears: parsed.futureYears } : {}),
    };
  } catch { return {}; }
}

export function writeStoredGs1YearWindow(window: Gs1YearWindow): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(GS1_YEAR_WINDOW_STORAGE_KEY, JSON.stringify(window));
  } catch { /* ignore quota errors */ }
}

/**
 * GS1 two-digit year window (GS1 General Specifications §7.12):
 * a YY value is resolved to the unique year that falls inside a sliding
 * window of 49 years in the past and 50 years in the future relative to the
 * reference year. The window is configurable for trading partners whose
 * legacy systems use a different cut-off.
 */

export interface Gs1YearWindow {
  /** Year used as "now"; defaults to the current local year. */
  referenceYear?: number;
  /** Years before the reference that remain addressable (default 49). */
  pastYears?: number;
  /** Years after the reference that remain addressable (default 50). */
  futureYears?: number;
}

export const GS1_YEAR_WINDOW_PAST = 49;
export const GS1_YEAR_WINDOW_FUTURE = 50;

export function normalizeYearWindow(window: Gs1YearWindow = {}, now: Date = new Date()): {
  referenceYear: number;
  pastYears: number;
  futureYears: number;
} {
  const stored = readStoredGs1YearWindow();
  const referenceYear = Math.trunc(window.referenceYear ?? stored.referenceYear ?? now.getFullYear());
  const pastYears = Math.max(0, Math.trunc(window.pastYears ?? stored.pastYears ?? GS1_YEAR_WINDOW_PAST));
  const futureYears = Math.max(0, Math.trunc(window.futureYears ?? stored.futureYears ?? GS1_YEAR_WINDOW_FUTURE));
  return { referenceYear, pastYears, futureYears };
}

/**
 * Resolve a two-digit year to a four-digit year inside the window.
 * Returns null when the window is too narrow to contain any candidate.
 */
export function resolveGs1TwoDigitYear(
  yy: number | string,
  window: Gs1YearWindow = {},
  now: Date = new Date(),
): number | null {
  const value = typeof yy === "string" ? Number(yy) : yy;
  if (!Number.isInteger(value) || value < 0 || value > 99) return null;
  const { referenceYear, pastYears, futureYears } = normalizeYearWindow(window, now);
  const min = referenceYear - pastYears;
  const max = referenceYear + futureYears;
  const start = Math.floor(min / 100) * 100;
  for (let century = start; century <= max; century += 100) {
    const candidate = century + value;
    if (candidate >= min && candidate <= max) return candidate;
  }
  return null;
}

export interface ResolvedGs1Date {
  year: number;
  month: number;
  day: number;
}

/**
 * Parse a GS1 date (YYMMDD, YYMM00, or YYYYMMDD) using the year window.
 * DD=00 is returned as 0 so callers can apply "whole month" semantics.
 */
export function resolveGs1DateValue(
  value: string,
  window: Gs1YearWindow = {},
  now: Date = new Date(),
): ResolvedGs1Date | null {
  if (!/^\d{6}$|^\d{8}$/.test(value)) return null;
  const year = value.length === 8 ? Number(value.slice(0, 4)) : resolveGs1TwoDigitYear(value.slice(0, 2), window, now);
  if (year === null) return null;
  const month = Number(value.slice(-4, -2));
  const day = Number(value.slice(-2));
  if (month < 1 || month > 12) return null;
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 0 || day > maxDay) return null;
  return { year, month, day: day === 0 ? 0 : day };
}

/** Format a Date as YYMMDD using the last two digits of its full year. */
export function formatGs1TwoDigitDate(date: Date, day = date.getDate()): string {
  const yy = String(date.getFullYear() % 100).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

/** Convert a date to a 5-digit YYJJJ Julian date (HIBC / GS1 day-of-year). */
export function formatGs1JulianDate(date: Date): string {
  const yy = String(date.getFullYear() % 100).padStart(2, "0");
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const current = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.round((current - start) / 86_400_000) + 1;
  return `${yy}${String(dayOfYear).padStart(3, "0")}`;
}

/** Resolve a 5-digit YYJJJ Julian date through the same year window. */
export function resolveGs1JulianDate(
  value: string,
  window: Gs1YearWindow = {},
  now: Date = new Date(),
): Date | null {
  if (!/^\d{5}$/.test(value)) return null;
  const year = resolveGs1TwoDigitYear(value.slice(0, 2), window, now);
  if (year === null) return null;
  const dayOfYear = Number(value.slice(2));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (dayOfYear < 1 || dayOfYear > (leap ? 366 : 365)) return null;
  return new Date(Date.UTC(year, 0, dayOfYear));
}