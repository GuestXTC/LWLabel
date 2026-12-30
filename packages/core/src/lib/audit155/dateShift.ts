export interface HmsOffset {
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
}

/** Independent H/M/S (+days) offset with exact millisecond arithmetic. */
export function applyHmsOffset(base: Date, off: HmsOffset): Date {
  const ms = ((off.days ?? 0) * 86400 + (off.hours ?? 0) * 3600 + (off.minutes ?? 0) * 60 + (off.seconds ?? 0)) * 1000;
  return new Date(base.getTime() + ms);
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Format date with tokens yyyy MM dd HH mm ss. */
export function formatDateTokens(d: Date, pattern = "yyyy-MM-dd HH:mm:ss"): string {
  return pattern
    .replaceAll("yyyy", String(d.getFullYear()))
    .replaceAll("MM", pad2(d.getMonth() + 1))
    .replaceAll("dd", pad2(d.getDate()))
    .replaceAll("HH", pad2(d.getHours()))
    .replaceAll("mm", pad2(d.getMinutes()))
    .replaceAll("ss", pad2(d.getSeconds()));
}

/** Business day (shift day) boundary: before cutoffHour belongs to previous calendar day. */
export function shiftDayDate(now: Date, cutoffHour: number): Date {
  const h = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (h < cutoffHour) d.setDate(d.getDate() - 1);
  return d;
}

export function shiftDayIso(now: Date, cutoffHour: number): string {
  const d = shiftDayDate(now, cutoffHour);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export interface ShiftWindow {
  id: string;
  name: string;
  /** Window start measured in minutes from midnight on the shift day (e.g. 22*60). */
  startMinutes: number;
  /** Window end measured in minutes from midnight on the shift day (can exceed 1440 for overnight shifts). */
  endMinutes: number;
}

/** Assign a timestamp to a shift relative to a business-day cutoff hour (handles cross-midnight). */
export function resolveShiftWindow(now: Date, cutoffHour: number, windows: readonly ShiftWindow[]): { shift: ShiftWindow; shiftDayIso: string } | null {
  const primary = shiftDayDate(now, cutoffHour);
  const previous = new Date(primary.getFullYear(), primary.getMonth(), primary.getDate() - 1);
  // A zero cutoff must still match the after-midnight tail of an overnight
  // window that began on the preceding business day.
  for (const base of [primary, previous]) {
    const relMin = (now.getTime() - base.getTime()) / 60000;
    for (const w of windows) {
      const endRel = w.endMinutes <= w.startMinutes ? w.endMinutes + 1440 : w.endMinutes;
      if (relMin >= w.startMinutes && relMin < endRel) {
        return { shift: w, shiftDayIso: `${base.getFullYear()}-${pad2(base.getMonth() + 1)}-${pad2(base.getDate())}` };
      }
    }
  }
  return null;
}

export function monthOffset(base: Date, monthDelta: number, policy: "clamp" | "endOfMonth" | "preserveEom" = "clamp"): Date {
  const y = base.getFullYear();
  const m = base.getMonth() + monthDelta;
  const day = base.getDate();
  const lastDayTarget = new Date(y, m + 1, 0).getDate();
  const lastDaySource = new Date(y, base.getMonth() + 1, 0).getDate();
  if (policy === "endOfMonth") return new Date(y, m + 1, 0, base.getHours(), base.getMinutes(), base.getSeconds());
  if (policy === "preserveEom" && day === lastDaySource) return new Date(y, m + 1, 0, base.getHours(), base.getMinutes(), base.getSeconds());
  return new Date(y, m, Math.min(day, lastDayTarget), base.getHours(), base.getMinutes(), base.getSeconds());
}

/** Offset weeks then optionally align to a target weekday (0=Sun..6=Sat). */
export function weekOffsetAlign(base: Date, weekDelta: number, alignWeekday?: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + weekDelta * 7, base.getHours(), base.getMinutes(), base.getSeconds());
  if (alignWeekday === undefined) return d;
  const diff = ((alignWeekday - d.getDay()) % 7 + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d;
}

/** SGD RTC hardware clock queries. */
export const RTC_SGD_KEYS = ["rtc.exists", "rtc.date", "rtc.time", "rtc.timezone", "rtc.unix_timestamp"] as const;

export function rtcQueryCommand(key: (typeof RTC_SGD_KEYS)[number]): string {
  return `! U1 getvar "${key}"`;
}

export function buildRtcQueryJob(): string {
  return RTC_SGD_KEYS.map((k) => rtcQueryCommand(k)).join("\r\n") + "\r\n";
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export interface ParsedRtc {
  unixSeconds?: number;
  dateIso?: string;
  timeHms?: string;
  datetime?: Date;
  exists?: boolean;
}

/** Parse SGD getvar responses for rtc.* keys (handles "DD Mon YYYY", ISO dates, HH:MM:SS with optional AM/PM, unix seconds). */
export function parseRtcResponses(raw: string): ParsedRtc {
  const out: ParsedRtc = {};
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const unquote = (s: string) => s.replace(/^"(.*)"$/, "$1").trim();
  for (const line of lines) {
    const uq = unquote(line);
    if (/^\d{10,13}$/.test(uq) && Number(uq) > 100000000) {
      out.unixSeconds = Number(uq.length === 13 ? Number(uq) / 1000 : uq);
      continue;
    }
    const mDayMon = uq.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
    if (mDayMon) {
      const mon = MONTH_NAMES[(mDayMon[2] ?? "").slice(0, 3).toLowerCase()];
      if (mon) out.dateIso = `${mDayMon[3]}-${pad2(mon)}-${pad2(Number(mDayMon[1]))}`;
      continue;
    }
    const mIso = uq.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (mIso) {
      out.dateIso = `${mIso[1]}-${pad2(Number(mIso[2]))}-${pad2(Number(mIso[3]))}`;
      continue;
    }
    const mTime = uq.match(/^(\d{1,2}):(\d{2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (mTime) {
      let hh = Number(mTime[1]);
      const ampm = (mTime[4] ?? "").toUpperCase();
      if (ampm === "PM" && hh < 12) hh += 12;
      if (ampm === "AM" && hh === 12) hh = 0;
      out.timeHms = `${pad2(hh)}:${mTime[2]}:${mTime[3]}`;
      continue;
    }
    if (uq === "yes" || uq === "no") out.exists = uq === "yes";
  }
  if (out.dateIso && out.timeHms) {
    const d = new Date(`${out.dateIso}T${out.timeHms}`);
    if (!Number.isNaN(d.getTime())) out.datetime = d;
  } else if (out.unixSeconds) {
    out.datetime = new Date(out.unixSeconds * 1000);
  }
  return out;
}

export interface DateValidityRule {
  minIso?: string;
  maxIso?: string;
  disallowWeekends?: boolean;
  holidays?: readonly string[];
  minDaysFromNow?: number;
}

export interface DateValidityResult {
  ok: boolean;
  code: "ok" | "invalid" | "beforeMin" | "afterMax" | "weekend" | "holiday" | "tooSoon";
  message: string;
}

/** Date value validity-range check (#306). */
export function validateDateValue(value: string | Date, rule: DateValidityRule, now = new Date()): DateValidityResult {
  const d = value instanceof Date ? value : new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { ok: false, code: "invalid", message: "日期格式无效" };
  const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  if (rule.minIso && iso < rule.minIso) return { ok: false, code: "beforeMin", message: `早于最早允许日期 ${rule.minIso}` };
  if (rule.maxIso && iso > rule.maxIso) return { ok: false, code: "afterMax", message: `晚于最晚允许日期 ${rule.maxIso}` };
  if (rule.disallowWeekends && (d.getDay() === 0 || d.getDay() === 6)) return { ok: false, code: "weekend", message: "周末（周六/周日）不在有效发货日期范围内" };
  if (rule.holidays?.includes(iso)) return { ok: false, code: "holiday", message: `${iso} 为节假日，不在有效范围内` };
  if (rule.minDaysFromNow !== undefined) {
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffDays = (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - startToday) / 86400000;
    if (diffDays < rule.minDaysFromNow) return { ok: false, code: "tooSoon", message: `距离今天不足 ${rule.minDaysFromNow} 天` };
  }
  return { ok: true, code: "ok", message: "日期有效" };
}
