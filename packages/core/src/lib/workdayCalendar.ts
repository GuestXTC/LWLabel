/**
 * Workday / holiday date shifting for clocks and expiry dates.
 *
 * Weekends default to Saturday/Sunday (JavaScript getDay(): 0 Sunday,
 * 6 Saturday). Holidays are calendar dates in local `yyyy-MM-dd` form. The
 * rollover direction is forward unless explicitly set to `back`.
 */

export interface WorkdayOptions {
  /** JS weekday numbers (0=Sunday … 6=Saturday); defaults to [0, 6]. */
  weekends?: readonly number[];
  /** Holiday dates formatted as local `yyyy-MM-dd`. */
  holidays?: ReadonlySet<string> | readonly string[];
  direction?: "forward" | "back";
}

export const DEFAULT_WEEKENDS: readonly number[] = [0, 6];

/** Formats a local Date as `yyyy-MM-dd` (timezone-safe for calendar rules). */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Parses a comma/semicolon/whitespace separated holiday list into a Set. */
export function parseHolidayList(text: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!text) return out;
  for (const part of text.split(/[\s,;，；]+/)) {
    const trimmed = part.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) out.add(trimmed);
  }
  return out;
}

/** Whether a date is a working day: not a configured weekend, not a holiday. */
export function isWorkday(date: Date, options: WorkdayOptions = {}): boolean {
  const weekends = options.weekends ?? DEFAULT_WEEKENDS;
  if (weekends.includes(date.getDay())) return false;
  const holidays = options.holidays;
  if (!holidays) return true;
  const key = localDateKey(date);
  if (holidays instanceof Set) return !holidays.has(key);
  return !(holidays as readonly string[]).includes(key);
}

/** Moves a date to the nearest workday in the requested direction. A date
 *  that is already a workday is returned unchanged (new Date copy). */
export function rollToWorkday(date: Date, options: WorkdayOptions = {}): Date {
  const step = options.direction === "back" ? -1 : 1;
  const next = new Date(date.getTime());
  // 20 years is far beyond any real holiday run; guards against a misconfigured
  // option set that marks every day non-working.
  for (let i = 0; i < 366 * 20; i++) {
    if (isWorkday(next, options)) return next;
    next.setDate(next.getDate() + step);
  }
  return next;
}