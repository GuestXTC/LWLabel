import { describe, expect, it } from "vitest";
import {
  formatXDimension,
  xDimensionFromUnit,
  xDimensionToUnit,
} from "./barcodeXDimension";
import { barcodeEciPrefix, barcodeEciSuffix } from "./barcodeEci";
import { hriText } from "./barcodeHri";
import { clockCtxFromLabel } from "./markerResolve";

describe("barcode X dimension units", () => {
  it("converts integer dots to mm and mil and back", () => {
    expect(xDimensionToUnit(2, 8, "mm")).toBeCloseTo(0.25);
    expect(formatXDimension(2, 8, "mm")).toBe("0.25");
    expect(formatXDimension(2, 8, "mil")).toBe("9.84");
    expect(xDimensionFromUnit(0.25, 8, "mm")).toBe(2);
    expect(xDimensionFromUnit(9.84, 8, "mil")).toBe(2);
    expect(formatXDimension(2, 8, "dots")).toBe("2");
  });

  it("clamps converted values and rejects invalid input", () => {
    expect(xDimensionFromUnit(0.001, 8, "mm", 2, 10)).toBe(2);
    expect(xDimensionFromUnit(50, 8, "mm", 2, 10)).toBe(10);
    expect(xDimensionFromUnit(Number.NaN, 8, "mm")).toBeNull();
    expect(xDimensionFromUnit(1, 0, "mm")).toBeNull();
  });
});

describe("standalone HRI helpers", () => {
  it("hides the trailing check digit when requested", () => {
    expect(hriText("ean13", "123456789012", { hriShowCheckDigit: true })).toBe("1234567890128");
    expect(hriText("ean13", "123456789012", { hriShowCheckDigit: false })).toBe("123456789012");
  });

  it("switches between encoded and raw values", () => {
    expect(hriText("code128", "AB12", { hriValueMode: "raw" })).toBe("AB12");
    expect(hriText("code39", "abc", { hriValueMode: "encoded" })).toBe("ABC");
    expect(hriText("code39", "abc", { hriValueMode: "raw" })).toBe("abc");
  });
});

describe("2D barcode ECI wrappers", () => {
  it("emits explicit UTF-8 ECI and restores it after an opt-out", () => {
    expect(barcodeEciPrefix(undefined)).toBe("");
    expect(barcodeEciPrefix(true)).toBe("^CI28");
    expect(barcodeEciPrefix(false)).toBe("^CI0");
    expect(barcodeEciSuffix(true)).toBe("");
    expect(barcodeEciSuffix(false)).toBe("^CI28");
  });
});

describe("clock holiday rollover", () => {
  it("rolls clock dates off holidays and weekends when enabled", () => {
    const holidayMonday = new Date(2026, 11, 28, 10, 0, 0);
    const rolled = clockCtxFromLabel(
      { clockRollWorkday: true, clockHolidays: "2026-12-28" },
      holidayMonday,
    ).now;
    expect(rolled?.getFullYear()).toBe(2026);
    expect(rolled?.getMonth()).toBe(11);
    expect(rolled?.getDate()).toBe(29);
  });

  it("keeps the date untouched when the rule is off", () => {
    const holidayMonday = new Date(2026, 11, 28, 10, 0, 0);
    const kept = clockCtxFromLabel({ clockHolidays: "2026-12-28" }, holidayMonday).now;
    expect(kept?.getDate()).toBe(28);
  });
});