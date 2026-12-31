import { describe, it, expect } from "vitest";
import {
  PAPER_PRESETS,
  dpmmForDpi,
  matchPaperPreset,
  parsePaperSide,
  roundPaperMm,
} from "./printerSetupPresets";

describe("printerSetupPresets", () => {
  it("offers 50×40 and 100×70 first at 203 dpi", () => {
    expect(PAPER_PRESETS[0]).toMatchObject({ id: "50x40", widthMm: 50, heightMm: 40, dpmm: 8 });
    expect(PAPER_PRESETS[1]).toMatchObject({ id: "100x70", widthMm: 100, heightMm: 70, dpmm: 8 });
  });

  it("parses label sides inside the printer range and rejects the rest", () => {
    expect(parsePaperSide("50")).toBe(50);
    expect(parsePaperSide(" 33.33 ")).toBe(33.3);
    expect(parsePaperSide("9.9")).toBeNull();
    expect(parsePaperSide("300.1")).toBeNull();
    expect(parsePaperSide("abc")).toBeNull();
    expect(parsePaperSide("")).toBeNull();
  });

  it("matches a typed size to its preset and leaves custom sizes unmatched", () => {
    expect(matchPaperPreset(50, 40)?.id).toBe("50x40");
    expect(matchPaperPreset(100, 70)?.id).toBe("100x70");
    expect(matchPaperPreset(80, 40)).toBeNull();
    expect(roundPaperMm(100.04)).toBe(100);
  });

  it("derives dpmm from printer dpi with an 8 dpmm fallback", () => {
    expect(dpmmForDpi(203)).toBe(8);
    expect(dpmmForDpi(300)).toBe(12);
    expect(dpmmForDpi(600)).toBe(24);
    expect(dpmmForDpi(undefined)).toBe(8);
    expect(dpmmForDpi(0)).toBe(8);
  });
});
