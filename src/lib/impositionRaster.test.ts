import { describe, expect, it } from "vitest";
import type { PdfPage } from "@lwlabel/core/lib/pdfWriter";
import { imposeLabelPages } from "./impositionRaster";

const bit = (page: PdfPage, x: number, y: number): boolean => {
  const stride = Math.ceil(page.width / 8);
  return (((page.mono[y * stride + (x >> 3)] ?? 0) & (0x80 >> (x & 7))) !== 0);
};

const label = (markX: number): PdfPage => {
  const width = 40;
  const height = 20;
  const mono = new Uint8Array(Math.ceil(width / 8) * height);
  const stride = Math.ceil(width / 8);
  mono[0 * stride + (markX >> 3)] = 0x80 >> (markX & 7);
  return { widthMm: 40, heightMm: 20, width, height, mono };
};

describe("imposeLabelPages", () => {
  it("tiles labels across columns and rows without altering dots", () => {
    const out = imposeLabelPages([label(0), label(39), label(5)], {
      sheetWidthMm: 100,
      sheetHeightMm: 50,
      labelWidthMm: 40,
      labelHeightMm: 20,
      marginMm: 2,
      gapXMm: 2,
      gapYMm: 2,
    });
    expect(out.plan.columns).toBe(2);
    expect(out.plan.rows).toBe(2);
    expect(out.pages).toHaveLength(1);
    const sheet = out.pages[0]!;
    expect(sheet.widthMm).toBe(100);
    expect(sheet.heightMm).toBe(50);
    // Three labels at the same 1 dot/mm: first at (2,2), second at x=44, third at y=24.
    expect(bit(sheet, 2, 2)).toBe(true);
    expect(bit(sheet, 44 + 39, 2)).toBe(true);
    expect(bit(sheet, 2 + 5, 24)).toBe(true);
    expect(bit(sheet, 39, 39)).toBe(false);
  });

  it("rotates a label 90 degrees and swaps its footprint", () => {
    const out = imposeLabelPages([label(0)], {
      sheetWidthMm: 20,
      sheetHeightMm: 40,
      labelWidthMm: 40,
      labelHeightMm: 20,
      marginMm: 0,
      gapXMm: 0,
      gapYMm: 0,
      allowRotate: true,
    });
    expect(out.plan.rotation).toBe(90);
    const sheet = out.pages[0]!;
    // Source top-left maps to top-right after clockwise rotation: x = height-1 = 19, y = 0.
    expect(bit(sheet, 19, 0)).toBe(true);
    expect(bit(sheet, 0, 0)).toBe(false);
  });

  it("starts another sheet when the labels overflow", () => {
    const out = imposeLabelPages([label(0), label(0), label(0)], {
      sheetWidthMm: 100,
      sheetHeightMm: 24,
      labelWidthMm: 40,
      labelHeightMm: 20,
      marginMm: 2,
      gapXMm: 2,
      gapYMm: 2,
    });
    expect(out.plan.perSheet).toBe(2);
    expect(out.pages).toHaveLength(2);
    expect(out.pages[1]!.widthMm).toBe(100);
    expect(bit(out.pages[1]!, 2, 2)).toBe(true);
  });

  it("keeps one page per label when the sheet is too small", () => {
    const input = [label(0), label(5)];
    const out = imposeLabelPages(input, {
      sheetWidthMm: 10,
      sheetHeightMm: 10,
      labelWidthMm: 40,
      labelHeightMm: 20,
    });
    expect(out.plan.feasible).toBe(false);
    expect(out.pages).toBe(input);
  });
});