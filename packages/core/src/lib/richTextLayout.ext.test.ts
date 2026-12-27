import { describe, it, expect } from "vitest";
import { layoutRichText, type RichBase, type RichMeasure, type RichRun } from "./richTextLayout";

// Every glyph advances 10 dots, regardless of style — makes gaps measurable.
const fixedMeasure: RichMeasure = (text) => text.length * 10;
const base: RichBase = {
  fontHeight: 30,
  fontWidth: 0,
  rotation: "N",
  align: "L",
  lineSpacing: 0,
  blockWidth: 0,
};
const run = (id: string, text: string, extra?: Partial<RichRun>): RichRun => ({ id, text, ...extra });

describe("layoutRichText justify / distributed alignment", () => {
  it("stretches word gaps on a justified non-final line to fill the block width", () => {
    // "AA BB CC" = 8 chars → 80 dots natural, stretched to the 100-dot frame:
    // two spaces each grow by 10 dots.
    const layout = layoutRichText([run("a", "AA BB CC\nDD")], { ...base, align: "J", blockWidth: 100 }, fixedMeasure);
    const first = layout.lines[0]!;
    expect(first.width).toBe(100);
    const lastSeg = first.segments[first.segments.length - 1]!;
    expect(lastSeg.text).toBe("CC");
    expect(lastSeg.x).toBe(80);
    // The final line is never stretched by Justify.
    expect(layout.lines[1]!.width).toBe(20);
  });

  it("expands the final line for Distributed (D) but not for Justify (J)", () => {
    const j = layoutRichText([run("a", "AA BB\nCC DD")], { ...base, align: "J", blockWidth: 100 }, fixedMeasure);
    const d = layoutRichText([run("a", "AA BB\nCC DD")], { ...base, align: "D", blockWidth: 100 }, fixedMeasure);
    expect(j.lines[0]!.width).toBe(100);
    expect(j.lines[1]!.width).toBe(50);
    expect(d.lines[1]!.width).toBe(100);
    const lastD = d.lines[1]!.segments[d.lines[1]!.segments.length - 1]!;
    expect(lastD.text).toBe("DD");
    expect(lastD.x).toBe(80);
  });

  it("splits per character for Distributed lines without spaces", () => {
    const d = layoutRichText([run("a", "ABCD")], { ...base, align: "D", blockWidth: 100 }, fixedMeasure);
    const segs = d.lines[0]!.segments;
    expect(segs.map((s) => s.text)).toEqual(["A", "B", "C", "D"]);
    expect(segs[1]!.x).toBeCloseTo(30, 5); // 10 + (100-40)/3
    expect(d.lines[0]!.width).toBeCloseTo(100, 5);
  });

  it("does not stretch when no block width is set", () => {
    const layout = layoutRichText([run("a", "AA BB CC")], { ...base, align: "J", blockWidth: 0 }, fixedMeasure);
    expect(layout.lines[0]!.segments).toHaveLength(1);
    expect(layout.lines[0]!.width).toBe(80);
  });
});

describe("layoutRichText run extensions", () => {
  it("carries italic through to the segment style", () => {
    const layout = layoutRichText([run("a", "X", { italic: true })], base, fixedMeasure);
    expect(layout.lines[0]!.segments[0]!.italic).toBe(true);
  });

  it("lets an explicit baselineOffset override the script-derived shift", () => {
    const sup = layoutRichText([run("a", "X", { script: "super" })], base, fixedMeasure);
    const manual = layoutRichText([run("a", "X", { script: "super", baselineOffset: 5 })], base, fixedMeasure);
    expect(sup.lines[0]!.segments[0]!.yOffset).toBeLessThan(0);
    expect(manual.lines[0]!.segments[0]!.yOffset).toBe(5);
  });
});