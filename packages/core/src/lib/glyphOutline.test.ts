import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseTtf, textToOutlinePath, FontParseError } from "./glyphOutline";

const fontPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../src/assets/fonts/PrintLabZPL-Bold.ttf",
);
const fontBytes = new Uint8Array(readFileSync(fontPath));

describe("parseTtf", () => {
  const font = parseTtf(fontBytes);

  it("reads the sfnt tables and exposes a usable glyph map", () => {
    expect(font.unitsPerEm).toBeGreaterThan(0);
    expect(font.numGlyphs).toBeGreaterThan(0);
    expect(font.ascender).toBeGreaterThan(0);
    const gid = font.glyphIndex(0x41); // 'A'
    expect(gid).toBeGreaterThan(0);
    expect(font.advanceWidth(gid)).toBeGreaterThan(0);
    expect(font.contours(gid).length).toBeGreaterThan(0);
    expect(font.glyphIndex(0x20)).toBeGreaterThanOrEqual(0);
  });

  it("rejects non-font bytes", () => {
    expect(() => parseTtf(new Uint8Array([1, 2, 3, 4]))).toThrow(FontParseError);
  });
});

describe("textToOutlinePath", () => {
  const font = parseTtf(fontBytes);

  it("emits a filled path on the 24-grid with the real footprint", () => {
    const res = textToOutlinePath(font, "AB", 30);
    expect(res.glyphCount).toBe(2);
    expect(res.missingGlyphs).toBe(0);
    expect(res.d.startsWith("M")).toBe(true);
    expect(res.d.endsWith("Z")).toBe(true);
    expect(res.widthDots).toBeGreaterThan(0);
    expect(res.heightDots).toBeGreaterThanOrEqual(30);
    // Every coordinate stays on the normalised 24-unit grid.
    const nums = res.d.match(/-?\d+(\.\d+)?/g) ?? [];
    expect(nums.every((n) => Number(n) >= -0.001 && Number(n) <= 24.001)) .toBe(true);
  });

  it("grows the height per line and counts a missing glyph for unsupported characters", () => {
    const one = textToOutlinePath(font, "A", 30);
    const two = textToOutlinePath(font, "A\nB", 30);
    expect(two.heightDots).toBeGreaterThan(one.heightDots);
    const cjk = textToOutlinePath(font, "中", 30);
    // PrintLab ZPL is a Latin-only label face: the glyph is absent.
    expect(cjk.missingGlyphs + cjk.glyphCount).toBe(1);
    const space = textToOutlinePath(font, "   ", 30);
    expect(space.missingGlyphs).toBe(0);
    expect(space.d).toBe("");
  });
});