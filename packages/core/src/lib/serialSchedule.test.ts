import { describe, expect, it } from "vitest";
import { advanceSerial, firstSerial, formatSerial, planSerialSchedule } from "./serialSchedule";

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
});