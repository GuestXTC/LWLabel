/**
 * Date engine for the formula language.
 *
 * Pure date parsing, arithmetic and formatting helpers. Dates cross formula
 * functions as a canonical transport string (`CANONICAL_FORMAT`), while
 * `parseDateValue` also accepts the common label patterns so a production
 * date coming from a variable needs no explicit parse in the simple cases.
 * No locale-dependent names: every extra token is numeric, which keeps the
 * engine deterministic across languages and on the headless path.
 */

/** Canonical transport between date functions, down to the second. */
export const CANONICAL_FORMAT = "yyyy-MM-dd HH:mm:ss";

export type DateUnit = "day" | "month" | "year" | "hour" | "minute" | "second";

const pad2 = (n: number): string => String(n).padStart(2, "0");
const pad3 = (n: number): string => String(n).padStart(3, "0");

/** Upper-case Chinese financial numerals 0-9 (壹贰叁肆伍陆柒捌玖拾). */
const CN_UPPER_DIGITS = "零壹贰叁肆伍陆柒捌玖";

/** Year read digit by digit (2026 -> 贰零贰陆); 0 is 零. */
function chineseUpperYear(year: number): string {
  return String(Math.max(0, Math.trunc(year)))
    .split("")
    .map((d) => CN_UPPER_DIGITS[Number(d)] ?? "")
    .join("");
}

/** 1-99 in upper-case Chinese numerals: 10 -> 拾, 12 -> 拾贰, 21 -> 贰拾壹. */
function chineseUpperNumber(n: number): string {
  const value = Math.max(0, Math.trunc(n));
  if (value <= 9) return CN_UPPER_DIGITS[value] ?? "";
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const ones = value % 10;
    return `${tens === 1 ? "" : CN_UPPER_DIGITS[tens]}拾${ones === 0 ? "" : CN_UPPER_DIGITS[ones]}`;
  }
  return [...String(value)].map((d) => CN_UPPER_DIGITS[Number(d)] ?? "").join("");
}

/** A-L (12 letters) and the same table skipping I/O (A-H, J-L, M). */
const MONTH_LETTERS = "ABCDEFGHIJKL";
const MONTH_LETTERS_SKIP_IO = "ABCDEFGHJKLM";

/** English month and weekday names for the MMMM/MMM/dddd/ddd mask tokens. */
const MONTH_NAMES_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_ABBRS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_ABBRS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Parse a date string against an explicit pattern built from the supported
 *  format tokens (yyyy, MM, dd, HH, mm, ss and separators). Returns null
 *  when the value does not match the pattern. */
function parseWithPattern(value: string, pattern: string): Date | null {
  const fields: Record<string, number> = { yyyy: 1970, MM: 1, dd: 1, HH: 0, mm: 0, ss: 0 };
  let vi = 0;
  let pi = 0;
  while (pi < pattern.length) {
    const token = ["yyyy", "MM", "dd", "HH", "mm", "ss"].find((t) => pattern.startsWith(t, pi));
    if (!token) {
      // Literal separator must match verbatim.
      if (value[vi] !== pattern[pi]) return null;
      vi += 1;
      pi += 1;
      continue;
    }
    const width = token.length;
    const slice = value.slice(vi, vi + width);
    if (!/^\d+$/.test(slice)) return null;
    fields[token] = Number(slice);
    vi += width;
    pi += width;
  }
  if (vi !== value.length) return null;
  const year = fields.yyyy ?? 1970;
  const month = fields.MM ?? 1;
  const day = fields.dd ?? 1;
  const d = new Date(year, month - 1, day, fields.HH ?? 0, fields.mm ?? 0, fields.ss ?? 0);
  // Reject an overflow (e.g. day 32 rolling into the next month).
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

/** Best-effort parse without a pattern: canonical transport first, then the
 *  common calendar/ordering conventions used on labels. */
function parseLoose(value: string): Date | null {
  const v = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(v);
  if (iso) {
    return new Date(
      Number(iso[1]),
      Number(iso[2]) - 1,
      Number(iso[3]),
      Number(iso[4] ?? 0),
      Number(iso[5] ?? 0),
      Number(iso[6] ?? 0),
    );
  }
  const slash = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(v);
  if (slash) return new Date(Number(slash[1]), Number(slash[2]) - 1, Number(slash[3]));
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (compact) return new Date(Number(compact[1]), Number(compact[2]) - 1, Number(compact[3]));
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (us) return new Date(Number(us[3]), Number(us[1]) - 1, Number(us[2]));
  return null;
}

/** Parse a date value, with an optional explicit pattern. */
export function parseDateValue(value: string, pattern?: string): Date | null {
  if (!value) return null;
  return pattern ? parseWithPattern(value.trim(), pattern) : parseLoose(value);
}

/** Add a whole number of units. Month/year math keeps the day-of-month and
 *  clamps to the last valid day (Jan 31 + 1 month -> Feb 28/29). */
export function addDate(date: Date, amount: number, unit: DateUnit): Date {
  const d = new Date(date);
  switch (unit) {
    case "day":
      d.setDate(d.getDate() + amount);
      return d;
    case "month": {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + amount);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, last));
      return d;
    }
    case "year": {
      const day = d.getDate();
      d.setDate(1);
      d.setFullYear(d.getFullYear() + amount);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, last));
      return d;
    }
    case "hour":
      d.setHours(d.getHours() + amount);
      return d;
    case "minute":
      d.setMinutes(d.getMinutes() + amount);
      return d;
    case "second":
      d.setSeconds(d.getSeconds() + amount);
      return d;
  }
}

/** Whole-unit difference `b - a`, truncated toward zero. Day precision uses
 *  calendar midnights so DST can't create a fractional day. */
export function dateWholeDiff(a: Date, b: Date, unit: DateUnit): number {
  if (unit === "day") {
    const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.trunc((midnight(b) - midnight(a)) / 86_400_000);
  }
  if (unit === "month") {
    const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    return Math.trunc(months + (b.getDate() - a.getDate()) / 31);
  }
  if (unit === "year") return Math.trunc(dateWholeDiff(a, b, "month") / 12);
  const ms: Record<Exclude<DateUnit, "day" | "month" | "year">, number> = {
    hour: 3_600_000,
    minute: 60_000,
    second: 1000,
  };
  return Math.trunc((b.getTime() - a.getTime()) / ms[unit]);
}

/** Day of year, 1-based. */
export function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.round((date.getTime() - start.getTime()) / 86_400_000) + 1;
}

/** ISO 8601 week number (1-53); Monday is the first day. */
export function isoWeek(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - day + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDay = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDay + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

/** Weekday number with Monday = 1 through Sunday = 7. */
export function weekdayNumber(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

/** Format a date with the numeric token set, including the engine tokens
 *  DDD (day of year), ww (ISO week) and e (weekday 1-7). Longer tokens are
 *  matched first so `dd` never shadows `DDD`.
 *
 *  Chinese date support: 年/月/日 are ordinary literals, so the everyday
 *  `yyyy年MM月dd日` and `yyyy年M月d日` patterns already work. Uppercase Chinese
 *  numerals use `YYYY` (full year, digit by digit), `YY` (two-digit year),
 *  `LL` (month 壹..拾贰) and `DD` (day 壹..叁拾壹).
 *
 * Month/weekday names use English `MMMM`/`MMM` (January/Jan) and
 * `dddd`/`ddd` (Monday/Mon) tokens for deterministic output on every platform.
 *
 *  Julian day formats: `DDD` is day-of-year 001-366; `J` is YYDDD and `JJ`
 *  is YYYYDDD. Twelve-hour clocks use `hh`/`h` with `A` (AM/PM) or `a` (am/pm). */
export function formatDateValue(date: Date, fmt: string): string {
  const order = [
    "AM/PM", "am/pm",
    "yyyy", "YYYY", "yy", "YY", "JJ", "J", "DDD", "DD", "dddd", "ddd", "dd", "d",
    "LL", "MMMM", "MMM", "MM", "ML", "MX", "M",
    "ww", "HH", "H", "hh", "h", "mm", "m", "ss", "s", "A", "a", "e",
  ];
  const values: string[] = [];
  let rest = fmt;
  let guard = 0;
  const month = date.getMonth() + 1;
  const hour24 = date.getHours();
  const hour12 = hour24 % 12 || 12;
  const meridiem = hour24 < 12 ? "AM" : "PM";
  while (rest.length > 0 && guard++ < 500) {
    const token = order.find((o) => rest.startsWith(o));
    if (!token) {
      values.push(rest[0] ?? "");
      rest = rest.slice(1);
      continue;
    }
    values.push(
      token === "yyyy" ? String(date.getFullYear())
      : token === "YYYY" ? chineseUpperYear(date.getFullYear())
      : token === "yy" ? pad2(date.getFullYear() % 100)
      : token === "YY" ? chineseUpperYear(date.getFullYear() % 100).padStart(2, "零")
      : token === "JJ" ? `${date.getFullYear()}${pad3(dayOfYear(date))}`
      : token === "J" ? `${pad2(date.getFullYear() % 100)}${pad3(dayOfYear(date))}`
      : token === "DDD" ? pad3(dayOfYear(date))
      : token === "DD" ? chineseUpperNumber(date.getDate())
      : token === "dddd" ? (WEEKDAY_NAMES_EN[date.getDay()] ?? "")
      : token === "ddd" ? (WEEKDAY_ABBRS_EN[date.getDay()] ?? "")
      : token === "dd" ? pad2(date.getDate())
      : token === "d" ? String(date.getDate())
      : token === "LL" ? chineseUpperNumber(month)
      : token === "MMMM" ? (MONTH_NAMES_EN[month - 1] ?? "")
      : token === "MMM" ? (MONTH_ABBRS_EN[month - 1] ?? "")
      : token === "MM" ? pad2(month)
      : token === "M" ? String(month)
      : token === "ML" ? (MONTH_LETTERS[month - 1] ?? "")
      : token === "MX" ? (MONTH_LETTERS_SKIP_IO[month - 1] ?? "")
      : token === "ww" ? pad2(isoWeek(date))
      : token === "HH" ? pad2(hour24)
      : token === "H" ? String(hour24)
      : token === "hh" ? pad2(hour12)
      : token === "h" ? String(hour12)
      : token === "AM/PM" ? meridiem
      : token === "am/pm" ? meridiem.toLowerCase()
      : token === "A" ? meridiem
      : token === "a" ? meridiem.toLowerCase()
      : token === "mm" ? pad2(date.getMinutes())
      : token === "m" ? String(date.getMinutes())
      : token === "ss" ? pad2(date.getSeconds())
      : token === "s" ? String(date.getSeconds())
      : String(weekdayNumber(date)),
    );
    rest = rest.slice(token.length);
  }
  return values.join("");
}

/** Canonical transport string for a date. */
export function toCanonical(date: Date): string {
  return formatDateValue(date, CANONICAL_FORMAT);
}
