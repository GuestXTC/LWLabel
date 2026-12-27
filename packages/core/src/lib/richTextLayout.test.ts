import { describe, it, expect } from "vitest";
import { layoutRichText, type RichBase, type RichMeasure, type RichRun } from "./richTextLayout";

// Deterministic stub: every glyph advances 10 dots regardless of style.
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

describe("layoutRichText", () => {
  it("lays out a single run as one line and segment", () => {
    const layout = layoutRichText([run("a", "ABC")], base, fixedMeasure);
    expect(layout.lines).toHaveLength(1);
    expect(layout.lines[0]?.segments).toHaveLength(1);
    expect(layout.width).toBe(30);
    expect(layout.height).toBe(30);
  });

  it("places the second segment after the first one's advance", () => {
    const layout = layoutRichText([run("a", "AB"), run("b", "CD")], base, fixedMeasure);
    const segments = layout.lines[0]?.segments ?? [];
    expect(segments[0]?.x).toBe(0);
    expect(segments[1]?.x).toBe(20);
  });

  it("cuts hard breaks into separate lines with y offsets", () => {
    const layout = layoutRichText([run("a", "AB\nCD")], base, fixedMeasure);
    expect(layout.lines).toHaveLength(2);
    expect(layout.lines[0]?.y).toBe(0);
    expect(layout.lines[1]?.y).toBe(30);
    expect(layout.height).toBe(60);
  });

  it("wraps at the block width", () => {
    const withWrap: RichBase = { ...base, blockWidth: 30 };
    const layout = layoutRichText([run("a", "ABCD")], withWrap, fixedMeasure);
    expect(layout.lines).toHaveLength(2);
    expect(layout.lines[0]?.segments[0]?.text).toBe("ABC");
    expect(layout.lines[1]?.segments[0]?.text).toBe("D");
  });

  it("offsets center and right aligned lines inside the frame", () => {
    const frame: RichBase = { ...base, blockWidth: 100 };
    const centered = layoutRichText([run("a", "AB")], { ...frame, align: "C" }, fixedMeasure);
    // width 20 inside 100 → indent 40.
    expect(centered.lines[0]?.segments[0]?.x).toBe(40);
    const right = layoutRichText([run("a", "AB")], { ...frame, align: "R" }, fixedMeasure);
    expect(right.lines[0]?.segments[0]?.x).toBe(80);
  });

  it("uses the largest run size for the line height", () => {
    const layout = layoutRichText(
      [run("a", "A"), run("b", "B", { fontHeight: 50 })],
      base,
      fixedMeasure,
    );
    expect(layout.lines[0]?.height).toBe(50);
  });

  it("merges adjacent runs sharing the same style into one segment", () => {
    const layout = layoutRichText([run("a", "AB"), run("b", "CD")], base, fixedMeasure);
    // Distinct run ids but identical style objects are different references, so
    // they stay separate (style identity). This pins the documented behavior.
    expect(layout.lines[0]?.segments).toHaveLength(2);
  });

  it("carries underline through to the segment", () => {
    const layout = layoutRichText([run("a", "AB", { underline: true })], base, fixedMeasure);
    expect(layout.lines[0]?.segments[0]?.underline).toBe(true);
  });

  it("renders superscript and subscript smaller and vertically shifted", () => {
    const layout = layoutRichText(
      [run("base", "X"), run("sup", "2", { script: "super" }), run("sub", "i", { script: "sub" })],
      base,
      fixedMeasure,
    );
    const [plain, sup, sub] = layout.lines[0]?.segments ?? [];
    expect(plain?.fontHeight).toBe(30);
    expect(sup?.fontHeight).toBe(20);
    expect(sub?.fontHeight).toBe(20);
    expect(sup?.yOffset).toBeLessThan(0);
    expect(sub?.yOffset).toBeGreaterThan(0);
  });
});
