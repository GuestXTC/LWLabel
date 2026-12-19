import { describe, expect, it } from "vitest";
import { dpmmForDpi, dpiForDpmm, isIntegerDensityRatio } from "./printDpi";

describe("printDpi", () => {
  it("maps head dpi to the nearest stored dpmm and defaults to 203 dpi", () => {
    expect(dpmmForDpi(203)).toBe(8);
    expect(dpmmForDpi(300)).toBe(12);
    expect(dpmmForDpi(600)).toBe(24);
    expect(dpmmForDpi(152)).toBe(6);
    expect(dpmmForDpi(undefined)).toBe(8);
    expect(dpmmForDpi(0)).toBe(8);
    expect(dpiForDpmm(12)).toBe(305);
  });

  it("recognises integer up/down density ratios", () => {
    expect(isIntegerDensityRatio(203, 406)).toBe(true);
    expect(isIntegerDensityRatio(300, 600)).toBe(true);
    expect(isIntegerDensityRatio(203, 600)).toBe(false);
    expect(isIntegerDensityRatio(203, 300)).toBe(false);
  });
});