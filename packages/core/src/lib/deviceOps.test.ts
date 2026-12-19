import { describe, expect, it } from "vitest";
import { computeDeviceOps, firstTelemetryNumber, parseOpsTelemetry } from "./deviceOps";

describe("computeDeviceOps", () => {
  const profile = {
    labelRollCount: 1000,
    labelRollCost: 80,
    ribbonLengthM: 300,
    ribbonCostPerRoll: 90,
    ribbonMmPerLabel: 50,
    headLifeLabels: 100000,
    baselineLabels: 100,
    currency: "CNY",
  };

  it("subtracts the baseline and computes remaining roll and ribbon", () => {
    const ops = computeDeviceOps(profile, 350);
    expect(ops.printedLabels).toBe(250);
    expect(ops.labelsRemaining).toBe(750);
    expect(ops.ribbonRemainingM).toBeCloseTo(287.5, 6);
    expect(ops.headLifeUsedPct).toBeCloseTo(0.25, 6);
    expect(ops.headLabelsRemaining).toBe(99750);
  });

  it("charges label plus ribbon cost per label and totals over the count", () => {
    const ops = computeDeviceOps(profile, 350);
    expect(ops.costPerLabel).toBeCloseTo(0.08 + (90 / 300) * 0.05, 8);
    expect(ops.totalCost).toBeCloseTo((0.08 + 0.015) * 250, 8);
  });

  it("wraps to a fresh roll and ribbon when exactly consumed", () => {
    expect(computeDeviceOps({ labelRollCount: 100, ribbonLengthM: 10, ribbonMmPerLabel: 100 }, 100).labelsRemaining).toBe(0);
    expect(computeDeviceOps({ labelRollCount: 100, ribbonLengthM: 10, ribbonMmPerLabel: 100 }, 100).ribbonRemainingM).toBe(0);
    expect(computeDeviceOps({ labelRollCount: 100 }, 0).labelsRemaining).toBe(100);
    expect(computeDeviceOps({ labelRollCount: 100 }, 101).labelsRemaining).toBe(99);
  });

  it("leaves values undefined when the profile has no budgets", () => {
    expect(computeDeviceOps({}, 12)).toEqual({ printedLabels: 12 });
    expect(computeDeviceOps({ labelRollCost: 5 }, 4)).toEqual({ printedLabels: 4 });
  });
});

describe("parseOpsTelemetry", () => {
  it("reads odometer and printhead counters from labelled lines", () => {
    const t = parseOpsTelemetry({
      odometer: "ODOMETER: 1,234.5 FT\r\n",
      printhead: "PRINTHEAD LIFE: 98765\r\n",
      alerts: "MAINTENANCE ALERT: CLEAN PRINTHEAD\r\nCLEAN PLATEN\r\n",
      info: "NEXT CLEANING AT 5000\r\n",
    });
    expect(t.odometer).toBe(1234.5);
    expect(t.printheadLife).toBe(98765);
    expect(t.alerts).toEqual(["MAINTENANCE ALERT: CLEAN PRINTHEAD", "CLEAN PLATEN"]);
    expect(t.info).toEqual(["NEXT CLEANING AT 5000"]);
    expect(t.raw).toContain("~HQOD");
  });

  it("tolerates unlabeled or missing replies", () => {
    expect(firstTelemetryNumber("  00042  ")).toBe(42);
    expect(parseOpsTelemetry({ odometer: "1234" }).odometer).toBe(1234);
    expect(parseOpsTelemetry({})).toEqual({ alerts: [], info: [], raw: "" });
  });
});