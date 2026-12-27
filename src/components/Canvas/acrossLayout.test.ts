import { describe, it, expect } from "vitest";
import { designAsPageLabel, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { guideSnapLinesDots } from "../../lib/rulerGuides";
import { acrossLayoutPx, withAcrossGuides } from "./acrossLayout";

const liner = (labelsAcross?: LabelConfig["labelsAcross"], over: Partial<LabelConfig> = {}) =>
  designAsPageLabel({ widthMm: 94, heightMm: 30, dpmm: 8, labelsAcross, ...over });

// Labels start at 0, 256 and 512 dots and are 240 wide. At dpmm 8 and scale 8 a dot is a px.
const row = liner({ count: 3, gapMm: 2 });
// 64 x 48 mm sheet, 4 mm margins, 8 mm gaps, two columns and two rows: 24 x 16 mm labels.
// Cells start at x 32 / 288 dots and y 32 / 224 dots at 8 dpmm.
const sheet = liner(
  { count: 2, gapMm: 8, rows: 2, rowGapMm: 8, marginTopMm: 4, marginBottomMm: 4, marginLeftMm: 4, marginRightMm: 4 },
  { widthMm: 64, heightMm: 48 },
);

describe("acrossLayoutPx", () => {
  it("lists the labels from the liner edge", () => {
    expect(acrossLayoutPx(row, 8)).toEqual({
      labels: [
        { x: 0, y: 0, width: 240, height: 240 },
        { x: 256, y: 0, width: 240, height: 240 },
        { x: 512, y: 0, width: 240, height: 240 },
      ],
    });
  });

  it("lists every cell of a sheet grid at its own row and column", () => {
    expect(acrossLayoutPx(sheet, 8)).toEqual({
      labels: [
        { x: 32, y: 32, width: 192, height: 128 },
        { x: 288, y: 32, width: 192, height: 128 },
        { x: 32, y: 224, width: 192, height: 128 },
        { x: 288, y: 224, width: 192, height: 128 },
      ],
    });
  });

  it("orders a column-major sheet down each column first", () => {
    const ordered = liner(
      { ...sheet.labelsAcross!, order: "column" },
      { widthMm: 64, heightMm: 48 },
    );
    expect(acrossLayoutPx(ordered, 8)?.labels.map((l) => [l.x, l.y])).toEqual([
      [32, 32],
      [32, 224],
      [288, 32],
      [288, 224],
    ]);
  });

  it("is null for a single label", () => {
    expect(acrossLayoutPx(liner(), 8)).toBeNull();
  });
});

describe("withAcrossGuides", () => {
  const lines = (label: ReturnType<typeof liner>, x: number[] = []) => guideSnapLinesDots(withAcrossGuides({ x, y: [5] }, label), 8);

  it("adds the edges and centre of every label after the guides", () => {
    // The outer edges and the centre of the middle label are the liner's, which the label rect snaps to.
    expect(lines(row, [10])).toEqual({ x: [80, 120, 240, 256, 496, 512, 632], y: [40] });
  });

  it("adds horizontal and vertical lines for a sheet grid", () => {
    const guides = guideSnapLinesDots(withAcrossGuides({ x: [], y: [] }, sheet), 8);
    expect(guides.x).toEqual([32, 128, 224, 288, 384, 480]);
    expect(guides.y).toEqual([32, 96, 160, 224, 288, 352]);
  });

  it("gives one line where two labels without a gap meet, and none a dot inside the liner edge", () => {
    // 20.1 mm at 8 dpmm is 161 dots, which two labels share as 80 and 81.
    expect(lines(liner({ count: 2, gapMm: 0 }, { widthMm: 20.1 })).x).toEqual([40, 80, 121]);
  });

  it("moves with the liner under ^LS", () => {
    expect(lines(liner({ count: 3, gapMm: 2 }, { labelShift: 16 })).x[0]).toBe(136);
  });

  it("returns the guides unchanged for a single label", () => {
    const guides = { x: [10], y: [5] };
    expect(withAcrossGuides(guides, liner())).toBe(guides);
  });
});