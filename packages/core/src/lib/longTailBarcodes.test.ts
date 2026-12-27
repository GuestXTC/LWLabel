import { describe, expect, it } from "vitest";
import {
  LONG_TAIL_SPECS,
  LONG_TAIL_SYMBOLOGIES,
  clearLongTailCache,
  isLongTailSymbology,
  longTailEncodeIssue,
  longTailGfa,
  longTailMatrix,
  type LongTailSymbology,
} from "./longTailBarcodes";
import { getEntry, ObjectRegistry } from "../registry";
import type { LabelObjectBase } from "../types/LabelObject";
import type { RasterBarcodeProps } from "../registry/longTail";
import { barcodeEncodeIssueWith } from "./barcodeDims";
import bwipjs from "bwip-js/browser";

function fnv1a(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function hasInk(bytes: Uint8Array): boolean {
  for (const byte of bytes) if (byte !== 0) return true;
  return false;
}

const GOLDEN: Record<LongTailSymbology, string> = {
  auspost: "11e075bc",
  code16k: "d572f35e",
  dotcode: "5fb84f2c",
  hanxin: "8cd30af5",
  identcode: "06e64515",
  imb: "607b5abd",
  japanpost: "91782c6e",
  leitcode: "697ee825",
  microqrcode: "5fadfe63",
  pharmacode: "f6a54335",
  pharmacode2: "87734669",
  rm4scc: "23125b9c",
  telepen: "3985f425",
  telepenNumeric: "e9cc1975",
};

describe("long-tail barcode raster kernel", () => {
  it("has a spec and registry entry for every symbology", () => {
    for (const sym of LONG_TAIL_SYMBOLOGIES) {
      expect(isLongTailSymbology(sym)).toBe(true);
      expect(LONG_TAIL_SPECS[sym].bcid).not.toBe("");
      expect((ObjectRegistry as Record<string, unknown>)[sym]).toBeDefined();
    }
    expect(isLongTailSymbology("code128")).toBe(false);
  });

  it("produces deterministic packed rasters and golden vectors for every symbology", () => {
    const actual: Record<string, string> = {};
    for (const sym of LONG_TAIL_SYMBOLOGIES) {
      const spec = LONG_TAIL_SPECS[sym];
      const raster = longTailMatrix(sym, spec.placeholder, spec.defaultWidth, spec.defaultHeight);
      expect(raster, sym).not.toBeNull();
      if (!raster) continue;
      expect(raster.widthDots).toBe(spec.defaultWidth);
      expect(raster.heightDots).toBe(spec.defaultHeight);
      expect(raster.paddedWidth % 8).toBe(0);
      expect(raster.bytes.length).toBe((raster.paddedWidth / 8) * raster.heightDots);
      expect(hasInk(raster.bytes), sym).toBe(true);
      const again = longTailMatrix(sym, spec.placeholder, spec.defaultWidth, spec.defaultHeight);
      expect(Array.from(again?.bytes ?? [])).toEqual(Array.from(raster.bytes));
      actual[sym] = fnv1a(raster.bytes);
    }
    expect(actual).toEqual(GOLDEN);
  });

  it("emits ^GFA with consistent header totals and memoises", () => {
    clearLongTailCache();
    const gfa = longTailGfa("telepen", "ABC123", 240, 80);
    expect(gfa).toMatch(/^\^GFA,\d+,\d+,\d+,[0-9A-F]+$/);
    const [, total, , bytesPerRow, hex] = (gfa ?? "").split(",");
    expect(parseInt(total ?? "0", 10)).toBe(hex!.length / 2);
    expect(parseInt(bytesPerRow ?? "0", 10)).toBe(30);
    expect(longTailGfa("telepen", "ABC123", 240, 80)).toBe(gfa);
  });

  it("reports encoder errors and empty content", () => {
    expect(longTailMatrix("telepen", "   ", 240, 80)).toBeNull();
    expect(longTailEncodeIssue("telepen", "", 240, 80)).toBe("content is empty");
    expect(longTailEncodeIssue("imb", "123", 360, 60)).toContain("20, 25, 29 or 31");
    expect(longTailEncodeIssue("pharmacode", "999999", 120, 80)).not.toBeNull();
    expect(longTailEncodeIssue("telepen", "ABC123", 240, 80)).toBeNull();
    expect(longTailEncodeIssue("microqrcode", "12345", 120, 120)).toBeNull();
    expect(longTailEncodeIssue("dotcode", "ABC123", 140, 100)).toBeNull();
  });

  it("encodes 2D module matrices with an integer module size inside the box", () => {
    const raster = longTailMatrix("microqrcode", "12345", 120, 120);
    expect(raster).not.toBeNull();
    // 13x13 modules -> floor(120/13) = 9 dots per module: 117 dots used, 3 blank at the right/bottom.
    for (let y = 0; y < 120; y++) {
      for (let x = 117; x < 120; x++) {
        const byte = raster!.bytes[y * raster!.bytesPerRow + (x >> 3)] ?? 0;
        expect(byte & (0x80 >> (x & 7))).toBe(0);
      }
    }
  });

  it("renders 1D bars through the full height for plain linear codes", () => {
    const raster = longTailMatrix("telepen", "ABC123", 240, 80);
    expect(raster).not.toBeNull();
    const bottomRowStart = 79 * raster!.bytesPerRow;
    const bottomRow = raster!.bytes.slice(bottomRowStart, bottomRowStart + raster!.bytesPerRow);
    expect(hasInk(bottomRow)).toBe(true);
  });
});

describe("raster barcode ZPL emission", () => {
  const base = { id: "obj-1", type: "telepen", x: 12, y: 34, rotation: 0, positionType: "FO" } as LabelObjectBase;

  it("emits an anchored ^GFA that matches the preview raster", () => {
    const entry = getEntry("telepen");
    expect(entry).toBeDefined();
    const props: RasterBarcodeProps = { content: "ABC123", symbology: "telepen", width: 240, height: 80 };
    const zpl = entry!.toZPL({ ...base, type: "telepen", props } as never, { variables: [], label: {} } as never);
    expect(zpl).toMatch(/^\^FO12,34\^GFA,\d+,\d+,\d+,[0-9A-F]+\^FS$/);
    expect(zpl).toContain(longTailGfa("telepen", "ABC123", 240, 80) ?? "missing");
  });

  it("leaves blank or unencodable content empty instead of printing a placeholder box", () => {
    const entry = getEntry("imb");
    const props: RasterBarcodeProps = { content: "123", symbology: "imb", width: 360, height: 60 };
    const zpl = entry!.toZPL({ ...base, type: "imb", props } as never, { variables: [], label: {} } as never);
    expect(zpl).toBe("^FO12,34^FS");
  });

  it("exposes content specs and raster footprint anchors", () => {
    const entry = getEntry("identcode");
    const spec = typeof entry!.contentSpec === "function" ? entry!.contentSpec({}) : entry!.contentSpec;
    expect(spec).toEqual({ charset: "0-9", validLengths: [11, 12] });
    const props: RasterBarcodeProps = { content: "", symbology: "identcode", width: 280, height: 80 };
    expect(entry!.anchorBox?.({ ...base, type: "identcode", props } as never)).toEqual({ x: 12, y: 34, width: 280, height: 80 });
  });
});

describe("long-tail barcode preflight", () => {
  const leaf = (type: string, props: RasterBarcodeProps) => ({ id: "obj-1", type, x: 0, y: 0, rotation: 0, props } as never);

  it("passes valid payloads and reports encoder errors", () => {
    expect(barcodeEncodeIssueWith(bwipjs as never, leaf("telepen", { content: "ABC123", symbology: "telepen", width: 240, height: 80 }), 8)).toBeNull();
    expect(barcodeEncodeIssueWith(bwipjs as never, leaf("imb", { content: "123", symbology: "imb", width: 360, height: 60 }), 8)).not.toBeNull();
  });

  it("treats blank content as handled elsewhere and rejects boxes that cannot fit a module", () => {
    expect(barcodeEncodeIssueWith(bwipjs as never, leaf("microqrcode", { content: "", symbology: "microqrcode", width: 120, height: 120 }), 8)).toBeNull();
    expect(barcodeEncodeIssueWith(bwipjs as never, leaf("microqrcode", { content: "12345", symbology: "microqrcode", width: 8, height: 8 }), 8)).not.toBeNull();
  });
});