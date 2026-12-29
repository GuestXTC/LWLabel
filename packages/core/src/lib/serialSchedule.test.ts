import { describe, expect, it } from "vitest";
import { advanceSerial, firstSerial, formatSerial, planSerialSchedule, resetPeriodAllowsResume, serialDayKey } from "./serialSchedule";

describe("serial schedule", () => {
  it("repeats each serial for its copies (copies decoupled from serial)", () => {
    const plan = planSerialSchedule({ start: 1, count: 3, copies: 3 });
    expect(plan.entries.map((e) => e.serial)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);
    expect(plan.entries.map((e) => e.copyIndex)).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2]);
    expect(plan.lastSerial).toBe(3);
    expect(plan.nextSerial).toBe(4);
  });

  it("advances every physical label in per-copy mode", () => {
    const plan = planSerialSchedule({ start: 1, count: 3, copies: 3, copiesMode: "perCopy" });
    expect(plan.entries.map((e) => e.serial)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("plans ten serials with three copies each exactly as requested", () => {
    const plan = planSerialSchedule({ start: 1, count: 10, copies: 3 });
    expect(plan.entries).toHaveLength(30);
    expect(plan.serials).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(plan.entries.slice(0, 6).map((e) => formatSerial(e.serial, { width: 3 }))).toEqual([
      "001", "001", "001", "002", "002", "002",
    ]);
  });

  it("rolls over at max back to min", () => {
    const plan = planSerialSchedule({ start: 4, count: 4, min: 1, max: 5 });
    expect(plan.serials).toEqual([4, 5, 1, 2]);
    expect(plan.nextSerial).toBe(3);
  });

  it("skips forbidden suffixes and wraps when the end is forbidden", () => {
    const plan = planSerialSchedule({ start: 1, count: 6, max: 14, skipSuffixes: [4] });
    expect(plan.serials).toEqual([1, 2, 3, 5, 6, 7]);
    expect(advanceSerial(13, { start: 1, min: 1, max: 14, skipSuffixes: [4] })).toBe(1);
    expect(advanceSerial(3, { start: 1, skipSuffixes: [4] })).toBe(5);
  });

  it("resumes after the last printed serial and respects rollover", () => {
    expect(firstSerial({ start: 1, max: 100, resumeFrom: 57 })).toBe(58);
    expect(firstSerial({ start: 1, min: 1, max: 99, resumeFrom: 99 })).toBe(1);
    expect(firstSerial({ start: 1, resumeFrom: 3, skipSuffixes: [4] })).toBe(5);
    const plan = planSerialSchedule({ start: 1, count: 2, max: 5, resumeFrom: 4 });
    expect(plan.serials).toEqual([5, 1]);
  });

  it("formats width, prefix and suffix", () => {
    expect(formatSerial(7, { width: 4, prefix: "SN", suffix: "-A" })).toBe("SN0007-A");
    expect(formatSerial(12345, { width: 3 })).toBe("12345");
  });

  it("returns an empty plan for count 0", () => {
    const plan = planSerialSchedule({ start: 10, count: 0 });
    expect(plan.entries).toEqual([]);
    expect(plan.lastSerial).toBeNull();
    expect(plan.nextSerial).toBe(10);
  });

  it("resets after a printed-label count across jobs", () => {
    const first = planSerialSchedule({
      start: 1,
      resumeFrom: 1,
      count: 3,
      copies: 1,
      resetAfter: 4,
      labelsSinceReset: 2,
    });
    expect(first.serials).toEqual([2, 3, 1]);
    expect(first.labelsSinceReset).toBe(1);
    const next = planSerialSchedule({
      start: 1,
      resumeFrom: first.lastSerial ?? undefined,
      count: 4,
      copies: 1,
      resetAfter: 4,
      labelsSinceReset: first.labelsSinceReset,
    });
    expect(next.serials).toEqual([2, 3, 4, 1]);
    expect(next.labelsSinceReset).toBe(1);
  });

  it("supports an explicit per-job start serial override", () => {
    expect(firstSerial({ start: 1, resumeFrom: 9, max: 20, startOverride: 5 })).toBe(5);
    const plan = planSerialSchedule({ start: 1, resumeFrom: 9, count: 2, startOverride: 5 });
    expect(plan.serials).toEqual([5, 6]);
  });

  it("restarts daily and monthly schedules on a new period", () => {
    const now = new Date(2026, 11, 29, 8, 0, 0);
    expect(serialDayKey(now)).toBe("2026-12-29");
    expect(resetPeriodAllowsResume({ mode: "daily" }, { day: "2026-12-29" }, now)).toBe(true);
    expect(resetPeriodAllowsResume({ mode: "daily" }, { day: "2026-12-28" }, now)).toBe(false);
    expect(resetPeriodAllowsResume({ mode: "monthly" }, { day: "2026-12-01" }, now)).toBe(true);
    expect(resetPeriodAllowsResume({ mode: "monthly" }, { day: "2026-11-30" }, now)).toBe(false);
    expect(resetPeriodAllowsResume({ mode: "daily" }, undefined, now)).toBe(false);
  });
});