import { describe, it, expect } from "vitest";
import {
  fbRows,
  stackShiftDots,
  textFootprintDots,
  textFrameRectDots,
  textVAlignShiftDots,
} from "./textBoxLayout";

const block = {
  content: "A\n\nB",
  fontHeight: 30,
  fontWidth: 0,
  rotation: "N" as const,
  blockWidth: 200,
  blockLines: 3,
};

describe("fbRows", () => {
  it("stacks rows at the line step without a paragraph gap", () => {
    const rows = fbRows(block);
    expect(rows.map((r) => r.text)).toEqual(["A", "", "B"]);
    expect(rows.map((r) => r.offsetDots)).toEqual([0, 30, 60]);
  });

  it("pushes the row after a blank row down by blockParaSpacing", () => {
    const rows = fbRows({ ...block, blockParaSpacing: 12 });
    expect(rows.map((r) => r.offsetDots)).toEqual([0, 30, 72]);
  });

  it("adds blockLineSpacing to every step", () => {
    const rows = fbRows({ ...block, blockLineSpacing: 6 });
    expect(rows.map((r) => r.offsetDots)).toEqual([0, 36, 72]);
  });
});

describe("stackShiftDots", () => {
  it("maps the stacking axis for every rotation", () => {
    expect(stackShiftDots("N", 10)).toEqual({ dx: 0, dy: 10 });
    expect(stackShiftDots("R", 10)).toEqual({ dx: -10, dy: 0 });
    expect(stackShiftDots("I", 10)).toEqual({ dx: 0, dy: -10 });
    expect(stackShiftDots("B", 10)).toEqual({ dx: 10, dy: 0 });
    expect(stackShiftDots("N", 0)).toEqual({ dx: 0, dy: 0 });
  });
});

describe("textVAlignShiftDots", () => {
  it("does nothing without an explicit middle/bottom alignment", () => {
    expect(textVAlignShiftDots({ ...block, valign: "T" })).toEqual({ dx: 0, dy: 0 });
    expect(textVAlignShiftDots(block)).toEqual({ dx: 0, dy: 0 });
  });

  it("centres two used rows inside a three-row cap", () => {
    // cap 3 rows × 30 = 90, content 2 rows (A, B; the blank row only counts
    // when content follows) → shift (90 - 60) / 2 = 15.
    const p = { ...block, content: "A\nB", blockLines: 3, valign: "M" as const };
    expect(textVAlignShiftDots(p)).toEqual({ dx: 0, dy: 15 });
  });

  it("pushes to the bottom with valign B", () => {
    const p = { ...block, content: "A\nB", blockLines: 3, valign: "B" as const };
    expect(textVAlignShiftDots(p)).toEqual({ dx: 0, dy: 30 });
  });

  it("is inert in plain single-line mode", () => {
    const p = { content: "A", fontHeight: 30, fontWidth: 0, rotation: "N" as const, valign: "B" as const };
    expect(textVAlignShiftDots(p)).toEqual({ dx: 0, dy: 0 });
  });
});

describe("textFrameRectDots", () => {
  it("returns null without a frame or with neither border nor fill", () => {
    expect(textFrameRectDots(block)).toBeNull();
    expect(
      textFrameRectDots({ ...block, textBox: { padding: 4, border: 0, rounding: 0, fill: false, color: "B" } }),
    ).toBeNull();
  });

  it("pads the block footprint on every side", () => {
    const rect = textFrameRectDots({
      ...block,
      textBox: { padding: 4, border: 1, rounding: 0, fill: false, color: "B" },
    });
    expect(rect).toEqual({ x: -4, y: -4, width: 208, height: 98 });
  });

  it("auto-size hugs the used lines instead of the line cap", () => {
    const fixed = textFootprintDots({ ...block, content: "A\nB", blockLines: 4 });
    const auto = textFootprintDots({
      ...block,
      content: "A\nB",
      blockLines: 4,
      textBox: { padding: 0, border: 1, rounding: 0, fill: false, color: "B", autoSize: true },
    });
    expect(fixed.bounds.height).toBe(120);
    expect(auto.bounds.height).toBe(60);
  });
});