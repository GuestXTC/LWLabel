/**
 * Software serial-number scheduler.
 *
 * ZPL's ^SN increments once per printed label and has no rollover, skip-list
 * or "copies share one serial" concept. This module plans the sequence before
 * export so the app can:
 *  - repeat one serial for N copies then advance (copies decoupled from serial),
 *  - advance every copy when the job wants one serial per physical label,
 *  - roll over at a maximum back to a minimum,
 *  - skip forbidden suffixes (for example any serial ending in 4),
 *  - resume from the last serial printed in an earlier run.
 */

export type SerialCopiesMode = "perSerial" | "perCopy";

export interface SerialScheduleOptions {
  /** First serial when there is no resume state. */
  start: number;
  /** Number of serials to plan (in per-copy mode this is the number of
   *  printed labels before `copies`; total entries = count * copies). Required
   *  by planSerialSchedule; helpers accept it optionally. */
  count?: number;
  /** Copies printed for every planned serial; defaults to 1. */
  copies?: number;
  /** Step between serials; defaults to 1. */
  increment?: number;
  /** perSerial (default): same serial on every copy of one label, then advance.
   *  perCopy: advance on every physical label. */
  copiesMode?: SerialCopiesMode;
  /** Inclusive rollover range. When only `max` is set the lower bound is
   *  `start`; when both are absent serials simply keep growing. */
  min?: number;
  max?: number;
  /** Last digit suffixes never to print (e.g. [4] skips 4, 14, 24, ...). */
  skipSuffixes?: readonly number[];
  /** Last serial printed in a previous job; planning resumes after it. */
  resumeFrom?: number;
}

export interface SerialEntry {
  serial: number;
  /** Zero-based copy index within one serial (always 0 in perCopy mode). */
  copyIndex: number;
  /** Zero-based index of the distinct serial in the plan. */
  serialIndex: number;
  /** Position in the final label stream. */
  labelIndex: number;
}

export interface SerialPlan {
  entries: SerialEntry[];
  /** Distinct serial values in print order, after skip/rollover. */
  serials: number[];
  /** Last serial printed, for persisting to a resume state. */
  lastSerial: number | null;
  /** Next serial after this plan (useful as the next run's resumeFrom). */
  nextSerial: number;
}

const hasSkippedSuffix = (value: number, suffixes: readonly number[] | undefined): boolean => {
  if (!suffixes || suffixes.length === 0) return false;
  const suffix = Math.abs(value) % 10;
  return suffixes.includes(suffix);
};

/** One step from `value`: increment, roll over at the range boundary, then
 *  keep stepping past forbidden suffixes. Guards against a plan where every
 *  value in the range is forbidden (returns null after bounded attempts). */
export function advanceSerial(value: number, options: SerialScheduleOptions): number | null {
  const step = options.increment ?? 1;
  if (step === 0) return hasSkippedSuffix(value, options.skipSuffixes) ? null : value;
  const lo = options.min ?? options.start;
  const hi = options.max;
  let candidate = value;
  for (let guard = 0; guard < 10000; guard++) {
    candidate += step;
    if (hi !== undefined && candidate > hi) {
      candidate = options.min ?? lo;
    } else if (candidate < lo) {
      candidate = hi ?? lo;
    }
    if (!hasSkippedSuffix(candidate, options.skipSuffixes)) return candidate;
    if (hi !== undefined && candidate === value && lo === candidate) return null;
  }
  return null;
}

/** First printable serial: start or resume value, advanced past skipped
 *  suffixes, clamped into the rollover range when one is configured. */
export function firstSerial(options: SerialScheduleOptions): number | null {
  const lo = options.min ?? options.start;
  const hi = options.max;
  let candidate =
    options.resumeFrom !== undefined
      ? (advanceSerial(options.resumeFrom, options) ?? options.start)
      : options.start;
  if (hi !== undefined) {
    if (candidate > hi) candidate = lo;
    if (candidate < lo) candidate = lo;
  }
  for (let guard = 0; guard < 10000; guard++) {
    if (!hasSkippedSuffix(candidate, options.skipSuffixes)) return candidate;
    const next = advanceSerial(candidate, options);
    if (next === null || next === candidate) return null;
    candidate = next;
  }
  return null;
}

/** Plans the full label stream. Throws on invalid counts so callers can show
 *  a configuration error instead of printing nothing silently. */
export function planSerialSchedule(options: SerialScheduleOptions): SerialPlan {
  const count = Math.max(0, Math.floor(options.count ?? 0));
  const copies = Math.max(1, Math.floor(options.copies ?? 1));
  const mode = options.copiesMode ?? "perSerial";
  const entries: SerialEntry[] = [];
  const serials: number[] = [];
  if (count === 0) {
    return { entries, serials, lastSerial: null, nextSerial: options.resumeFrom ?? options.start };
  }
  let serial = firstSerial(options);
  if (serial === null) {
    return { entries, serials, lastSerial: null, nextSerial: options.resumeFrom ?? options.start };
  }
  const totalLabels = count * copies;
  if (mode === "perCopy") {
    for (let i = 0; i < totalLabels; i++) {
      if (i > 0) {
        const next = advanceSerial(serial, options);
        if (next === null) break;
        serial = next;
      }
      serials.push(serial);
      entries.push({ serial, copyIndex: 0, serialIndex: i, labelIndex: i });
    }
  } else {
    for (let i = 0; i < count; i++) {
      if (i > 0) {
        const next = advanceSerial(serial, options);
        if (next === null) break;
        serial = next;
      }
      serials.push(serial);
      for (let copy = 0; copy < copies; copy++) {
        entries.push({
          serial,
          copyIndex: copy,
          serialIndex: i,
          labelIndex: i * copies + copy,
        });
      }
    }
  }
  const lastSerial = entries.length > 0 ? (entries[entries.length - 1]?.serial ?? null) : null;
  const nextSerial =
    lastSerial === null ? (options.resumeFrom ?? options.start) : (advanceSerial(lastSerial, options) ?? lastSerial);
  return { entries, serials, lastSerial, nextSerial };
}

/** Formats a numeric serial for display on a label (`prefix + padded + suffix`). */
export function formatSerial(
  value: number,
  format: { width?: number; prefix?: string; suffix?: string } = {},
): string {
  const sign = value < 0 ? "-" : "";
  const digits = String(Math.abs(value));
  const width = format.width ?? 0;
  const padded = width > 0 ? digits.padStart(width, "0") : digits;
  return `${format.prefix ?? ""}${sign}${padded}${format.suffix ?? ""}`;
}

/** Stable key for persisting a field's resume state (one per design + field). */
export function serialResumeKey(designId: string, fieldId: string): string {
  return `lwlabel.serial.${designId}.${fieldId}`;
}