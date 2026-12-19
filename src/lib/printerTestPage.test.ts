import { describe, expect, it } from "vitest";
import { buildTestPage } from "./printerTestPage";
import {
  applyZplOffset,
  clearPrinterOverride,
  computeCalibrationOffset,
  getPrinterOverride,
  localPrinterOverrideKey,
  savePrinterOverride,
  shiftMono,
  zplFromMono,
} from "./printerOverrides";

const ink = (raster: { width: number; height: number; mono: Uint8Array }, x: number, y: number): boolean => {
  const stride = Math.ceil(raster.width / 8);
  return ((raster.mono[y * stride + (x >> 3)] ?? 0) & (0x80 >> (x & 7))) !== 0;
};

describe("printer test page", () => {
  it("renders exact target-head dots at 203 dpi", () => {
    const page = buildTestPage({ widthMm: 50, heightMm: 40, dpi: 203, profileLabel: "zebra-zd230", protocol: "zpl" });
    expect(page.raster.width).toBe(400);
    expect(page.raster.height).toBe(320);
    expect(page.svg).toContain('viewBox="0 0 400 320"');
    expect(page.svg).toContain('shape-rendering="crispEdges"');
  });

  it("prints the 5 mm outer rule and shifts it with the calibration offset", () => {
    const base = buildTestPage({ widthMm: 50, heightMm: 40, dpi: 203 });
    expect(ink(base.raster, 40, 40)).toBe(true);
    expect(ink(base.raster, 0, 0)).toBe(false);

    const shifted = buildTestPage({ widthMm: 50, heightMm: 40, dpi: 203, offsetXMm: 1, offsetYMm: 1 });
    expect(ink(shifted.raster, 48, 48)).toBe(true);
    expect(ink(shifted.raster, 40, 40)).toBe(false);
  });

  it("keeps 1:1 pixel output for 300 dpi and different label heights", () => {
    const page = buildTestPage({ widthMm: 60, heightMm: 30, dpi: 300, protocol: "tspl" });
    expect(page.raster.width).toBe(709);
    expect(page.raster.height).toBe(354);
    expect(page.raster.mono.length).toBe(Math.ceil(709 / 8) * 354);
  });
});

describe("calibration offset math", () => {
  it("moves content toward the target border", () => {
    expect(computeCalibrationOffset({ offsetXMm: 0, offsetYMm: 0 }, { leftMm: 3, topMm: 4 })).toEqual({
      offsetXMm: 2,
      offsetYMm: 1,
    });
  });

  it("adds to the previous offset and rounds to 0.1 mm", () => {
    expect(computeCalibrationOffset({ offsetXMm: 1, offsetYMm: -1 }, { leftMm: 6.5, topMm: 4.25 })).toEqual({
      offsetXMm: -0.5,
      offsetYMm: -0.2,
    });
  });

  it("clamps wild measurements instead of storing absurd offsets", () => {
    expect(computeCalibrationOffset({ offsetXMm: 0, offsetYMm: 0 }, { leftMm: -5, topMm: 200 })).toEqual({
      offsetXMm: 5,
      offsetYMm: -50,
    });
  });
});

describe("raster and ZPL offset application", () => {
  it("shifts raster ink and clips at the label edge", () => {
    const src = { width: 8, height: 2, mono: new Uint8Array([0x80, 0]) };
    const moved = shiftMono(src, 2, 1);
    expect(ink(moved, 2, 1)).toBe(true);
    expect(ink(moved, 0, 0)).toBe(false);

    const clipped = shiftMono(src, -1, 0);
    expect(ink(clipped, 0, 0)).toBe(false);
    expect(clipped.mono.every((b) => b === 0)).toBe(true);
  });

  it("moves every ^FO/^FT field and clamps negative results", () => {
    const zpl = "^XA^FO10,20^FDTEST^FS^FT4,4^FDX^FS^XZ";
    expect(applyZplOffset(zpl, 5, -10)).toBe("^XA^FO15,10^FDTEST^FS^FT9,0^FDX^FS^XZ");
    expect(applyZplOffset(zpl, 0, 0)).toBe(zpl);
  });

  it("encodes a MonoRaster as exact ^GFA bytes", () => {
    const zpl = zplFromMono({ width: 8, height: 2, mono: new Uint8Array([0x80, 0]) });
    expect(zpl).toContain("^PW8");
    expect(zpl).toContain("^LL2");
    expect(zpl).toContain("^GFA,2,2,1,8000");
    expect(zpl).toContain("^XZ");
  });
});

describe("per-device override storage", () => {
  it("stores, normalizes and clears one printer without touching another", () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
    Object.defineProperty(globalThis, "localStorage", { value: fakeStorage, configurable: true });

    const a = localPrinterOverrideKey("QR-588 Printer");
    const b = localPrinterOverrideKey("Zebra ZD230");
    savePrinterOverride(a, { offsetXMm: 1.24, offsetYMm: -2.36, density: 99, speed: 0 });
    expect(getPrinterOverride(a)).toMatchObject({ offsetXMm: 1.2, offsetYMm: -2.4, density: 15, speed: 1 });
    expect(getPrinterOverride(b)).toEqual({ offsetXMm: 0, offsetYMm: 0 });
    savePrinterOverride(b, { offsetXMm: 0.5, offsetYMm: 0 });
    clearPrinterOverride(a);
    expect(getPrinterOverride(a)).toEqual({ offsetXMm: 0, offsetYMm: 0 });
    expect(getPrinterOverride(b)).toMatchObject({ offsetXMm: 0.5 });
  });
});