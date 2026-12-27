import { describe, it, expect } from "vitest";
import { parseRtf, parseRtfColorTable } from "./rtfImport";

describe("parseRtfColorTable", () => {
  it("index-aligns colours with \\cfN and leaves slot 0 auto", () => {
    const table = parseRtfColorTable("{\\rtf1{\\colortbl;\\red255\\green0\\blue0;\\red0\\green128\\blue64;}}");
    expect(table[0]).toBe("");
    expect(table[1]).toBe("#ff0000");
    expect(table[2]).toBe("#008040");
  });
});

describe("parseRtf", () => {
  const src =
    "{\\rtf1\\ansi{\\colortbl;\\red255\\green0\\blue0;}Hello \\b Bold\\b0  \\i It\\i0  \\ul U\\ulnone  \\fs48 Big\\plain  end}";

  it("keeps bold, italic, underline and size overrides as separate runs", () => {
    const res = parseRtf(src, { dotsPerPoint: 2.835 });
    expect(res.text).toBe("Hello Bold It U Big end");
    const bold = res.runs.find((r) => r.text === "Bold");
    expect(bold?.bold).toBe(true);
    const ital = res.runs.find((r) => r.text === "It");
    expect(ital?.italic).toBe(true);
    const under = res.runs.find((r) => r.text === "U");
    expect(under?.underline).toBe(true);
    const big = res.runs.find((r) => r.text === "Big");
    // \fs48 = 24pt → 24 × 2.835 ≈ 68 dots; body \fs24 = 12pt → 34 dots.
    expect(big?.fontHeight).toBe(68);
    expect(res.baseFontHeight).toBe(34);
  });

  it("drops the body size from runs that match baseFontHeight", () => {
    const res = parseRtf("{\\rtf1\\ansi\\fs24 plain}");
    expect(res.baseFontHeight).toBe(34);
    expect(res.runs[0]?.fontHeight).toBeUndefined();
    expect(res.runs[0]?.text).toBe("plain");
  });

  it("maps \\cfN through the colour table", () => {
    const res = parseRtf("{\\rtf1{\\colortbl;\\red255\\green0\\blue0;}\\cf1 Red}");
    expect(res.runs.some((r) => r.text === "Red" && r.color === "#ff0000")).toBe(true);
  });

  it("handles super/subscript and paragraph breaks", () => {
    const res = parseRtf("{\\rtf1 m\\super 2\\nosupersub \\sub i\\nosupersub\\par next}");
    expect(res.runs.find((r) => r.text.trim() === "2")?.script).toBe("super");
    expect(res.runs.find((r) => r.text.trim() === "i")?.script).toBe("sub");
    expect(res.text).toContain("\nnext");
  });

  it("decodes \\uN with its ANSI fallback skipped", () => {
    const res = parseRtf("{\\rtf1\\ansi \\u20013 ?}");
    expect(res.text).toBe("中");
  });

  it("ignores destination groups such as fonttbl and pict", () => {
    const res = parseRtf("{\\rtf1{\\fonttbl{\\f0 Arial;}}{\\*\\pict 0011}Body}");
    expect(res.text).toBe("Body");
  });

  it("never throws on malformed input and warns when the header is missing", () => {
    const res = parseRtf("plain text");
    expect(res.text).toBe("plain text");
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});