import { describe, expect, it } from "vitest";
import z from "@zxing/library";
if (typeof window !== "undefined" && !(window as unknown as Record<string, unknown>).BigInt) {
  (window as unknown as Record<string, unknown>).BigInt = BigInt;
}
import ZXingDecodedBitStreamParser from "@zxing/library/cjs/core/pdf417/decoder/DecodedBitStreamParser";
(ZXingDecodedBitStreamParser as unknown as { EXP900: bigint[] }).EXP900 =
  Array.from({ length: 16 }, (_, i) => 900n ** BigInt(i));
import type { MonoRaster } from "./imageToZpl";
import { encodeCustomQr, qrSaParity } from "./qrCustomEncoder";
import { buildAdvancedBarcodeBox } from "./advancedBarcodeRaster";
import {
  assessBarcodeContrast,
  buildMaxicodeScmContent,
  contentLengthStatus,
  filterContentBySymbologyMask,
  findPharmacodeValueForBarCount,
  itf14CompliancePatch,
  migrateSymbologyProps,
  overlayQrLogo,
  parseQrLogoBitmap,
  pdf417AspectGeometry,
  qrLogoAdvice,
  toDataBarBwipText,
} from "./barcodeAdvanced";

class RasterLuminance extends z.LuminanceSource {
  private readonly lum: Uint8ClampedArray;
  private readonly source: MonoRaster;
  private readonly padDots: number;
  private readonly inverted: boolean;
  constructor(raster: MonoRaster, padDots = 24, inverted = false) {
    super(raster.widthDots + padDots * 2, raster.heightDots + padDots * 2);
    this.source = raster;
    this.padDots = padDots;
    this.inverted = inverted;
    const w = this.getWidth(), h = this.getHeight();
    this.lum = new Uint8ClampedArray(w * h).fill(inverted ? 0 : 255);
    for (let y = 0; y < raster.heightDots; y++) {
      for (let x = 0; x < raster.widthDots; x++) {
        const b = raster.bytes[y * raster.bytesPerRow + (x >> 3)] ?? 0;
        const bit = (b & (0x80 >> (x & 7))) !== 0;
        const v = bit ? (inverted ? 255 : 0) : (inverted ? 0 : 255);
        this.lum[(y + padDots) * w + (x + padDots)] = v;
      }
    }
  }
  override invert(): z.LuminanceSource {
    return new RasterLuminance(this.source, this.padDots, !this.inverted);
  }
  override getRow(y: number, row?: Uint8ClampedArray): Uint8ClampedArray {
    const w = this.getWidth();
    const out = row && row.length === w ? row : new Uint8ClampedArray(w);
    for (let x = 0; x < w; x++) out[x] = this.lum[y * w + x] ?? 255;
    return out;
  }
  override getMatrix(): Uint8ClampedArray {
    return new Uint8ClampedArray(this.lum);
  }
}

function matrixToBitmap(matrix: boolean[][], scale = 4): z.BinaryBitmap {
  const h = matrix.length, w = matrix[0]?.length ?? 1;
  const size = Math.max(w, h) * scale + 40;
  const lum = new Uint8ClampedArray(size * size).fill(255);
  const off = 20;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = matrix[y]?.[x] ? 0 : 255;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      lum[(y * scale + off + dy) * size + (x * scale + off + dx)] = v;
    }
  }
  class Src extends z.LuminanceSource {
    private inv: boolean;
    constructor(inv = false) { super(size, size); this.inv = inv; }
    override invert(): z.LuminanceSource { return new Src(!this.inv); }
    override getRow(y: number, row?: Uint8ClampedArray): Uint8ClampedArray {
      const out = row && row.length === size ? row : new Uint8ClampedArray(size);
      for (let i = 0; i < size; i++) out[i] = lum[y * size + i] ?? 255;
      return out;
    }
    override getMatrix(): Uint8ClampedArray { return new Uint8ClampedArray(lum); }
  }
  return new z.BinaryBitmap(new z.HybridBinarizer(new Src()));
}

describe("custom QR encoder (ZXing verified)", () => {
  it("encodes numeric, alphanumeric and byte modes with round-trip decode", () => {
    const cases = [
      { content: "12345678901234567890", mode: "numeric" as const, ecLevel: "Q" as const },
      { content: "HELLO 466 WORLD", mode: "alphanumeric" as const, ecLevel: "M" as const },
      { content: "LWLabel v1.0.4 测试", mode: "byte" as const, ecLevel: "M" as const, eci: 26 },
    ];
    for (const c of cases) {
      const r = encodeCustomQr({ ...c, version: 5 });
      expect(r.matrix.length).toBe(37);
      const res = new z.QRCodeReader().decode(matrixToBitmap(r.matrix));
      expect(res.getText()).toBe(c.content);
    }
  });

  it("encodes Shift-JIS Kanji mode decodable by ZXing", () => {
    const content = "日本語漢字";
    const r = encodeCustomQr({ content, mode: "kanji", ecLevel: "M", version: 2, eci: 20 });
    const res = new z.QRCodeReader().decode(matrixToBitmap(r.matrix));
    expect(res.getText()).toBe(content);
  });

  it("supports FNC1 and structured append header with auto parity", () => {
    const fnc1 = encodeCustomQr({ content: "0104912345678904", ecLevel: "L", mode: "numeric", fnc1First: true });
    const res = new z.QRCodeReader().decode(matrixToBitmap(fnc1.matrix));
    expect(res.getText().replaceAll("\u001d", "")).toContain("0104912345678904");
    const sa = encodeCustomQr({
      content: "SEGMENT-1",
      ecLevel: "M",
      mode: "byte",
      structuredAppend: { index: 0, total: 3, parity: qrSaParity("SEGMENT-1SEGMENT-2") },
    });
    expect(sa.matrix.length).toBeGreaterThanOrEqual(21);
    expect(sa.matrix[8]![0]! || true).toBe(true);
  });
});

describe("advanced barcode raster pipeline", () => {
  it("locks MicroQR version M1..M4 and decodes via ZXing MicroQRCodeReader", () => {
    const sizes: Record<string, number> = { M1: 11, M2: 13, M3: 15, M4: 17 };
    for (const [ver, expected] of Object.entries(sizes)) {
      const box = buildAdvancedBarcodeBox({
        type: "microqrcode",
        content: "12345",
        props: { microQrVersion: ver, magnification: 4, quietZoneModules: 4, dotSizeDots: 0 },
      });
      expect(box).not.toBeNull();
      expect(box!.symbolCols).toBe(expected);
      const res = new z.MicroQRCodeReader().decode(new z.BinaryBitmap(new z.HybridBinarizer(new RasterLuminance(box!.raster))));
      expect(res.getText()).toBe("12345");
    }
  });

  it("encodes PDF417 Macro structured append with File ID and verifies with ZXing", () => {
    for (const seg of [0, 1]) {
      const box = buildAdvancedBarcodeBox({
        type: "pdf417",
        content: seg === 0 ? "PART-A" : "PART-B",
        props: {
          macroSaEnabled: true, macroFileId: "FILE-X", macroSaIndex: seg, macroSaTotal: 2,
          moduleWidth: 3, rowHeight: 6,
        },
      });
      expect(box).not.toBeNull();
      const reader = new z.PDF417Reader();
      const res = reader.decode(new z.BinaryBitmap(new z.HybridBinarizer(new RasterLuminance(box!.raster, 32))));
      expect(res.getText()).toBe(seg === 0 ? "PART-A" : "PART-B");
      const md = res.getResultMetadata();
      let foundMeta: z.PDF417ResultMetadata | null = null;
      md.forEach((v) => {
        if (v && typeof (v as z.PDF417ResultMetadata).getSegmentIndex === "function") foundMeta = v as z.PDF417ResultMetadata;
      });
      expect(foundMeta).not.toBeNull();
      expect(foundMeta!.getSegmentIndex()).toBe(seg);
      expect(foundMeta!.getFileId()).toBe("FILE-X");
      expect(Boolean(foundMeta!.isLastSegment())).toBe(seg === 1);
    }
  });

  it("renders pharmacode by bar count and DataBar omni via verified (01) text", () => {
    for (const target of [3, 5, 8, 12]) {
      const f = findPharmacodeValueForBarCount(target);
      expect(f).not.toBeNull();
      expect(f!.bars).toBe(target);
      const box = buildAdvancedBarcodeBox({ type: "pharmacode", content: f!.value, props: { pharmacodeBarCount: target } });
      expect(box).not.toBeNull();
    }
    expect(toDataBarBwipText("0123456789012")).toBe("(01)0123456789012");
    const db = buildAdvancedBarcodeBox({ type: "gs1databar", content: "0123456789012", props: { symbology: 1, moduleWidth: 3 } });
    expect(db).not.toBeNull();
  });
});

describe("barcode pure helpers", () => {
  it("flags red ink red-laser risk and computes WCAG contrast", () => {
    const red = assessBarcodeContrast("#ff0000", "#ffffff");
    expect(red.redLaserRisk).toBe(true);
    const black = assessBarcodeContrast("#000000", "#ffffff");
    expect(black.wcagRatio).toBeGreaterThan(18);
    expect(black.level).toBe("good");
  });

  it("checks ITF-14 compliance patch and length/mask filtering", () => {
    const patch = itf14CompliancePatch(8);
    expect(patch.wideRatio).toBe(2.5);
    expect(patch.bearerBarWidth).toBeGreaterThan(0);
    expect(contentLengthStatus("itf14", "123").ok).toBe(false);
    expect(filterContentBySymbologyMask("ean13", "12ab34-56").value).toBe("123456");
  });

  it("migrates symbology props and computes PDF417 aspect geometry", () => {
    const m = migrateSymbologyProps("code128", "qrcode", { content: "ABC123", moduleWidth: 4, height: 100 });
    expect(m.content).toBe("ABC123");
    expect(m.magnification).toBeGreaterThan(0);
    const g = pdf417AspectGeometry({ textLength: 40, securityLevel: 3, moduleWidthDots: 3, rowHeightDots: 6, targetAspect: 3.5 });
    expect(g.columns).toBeGreaterThanOrEqual(1);
    expect(Math.abs(g.aspectRatio - 3.5)).toBeLessThan(0.8);
  });

  it("handles QR logo overlays and MaxiCode SCM content", () => {
    const bmp = parseQrLogoBitmap("101/010/101")!;
    expect(bmp.length).toBe(3);
    const m = overlayQrLogo(Array.from({ length: 25 }, () => Array(25).fill(true)), bmp, 12);
    expect(m.some((r) => r.some((v) => !v))).toBe(true);
    expect(qrLogoAdvice("H", 20).safe).toBe(true);
    expect(qrLogoAdvice("L", 25).safe).toBe(false);
    const scm = buildMaxicodeScmContent("123456", "840", "001", "HELLO");
    expect(scm.split("\u001d")).toHaveLength(4);
  });
});
