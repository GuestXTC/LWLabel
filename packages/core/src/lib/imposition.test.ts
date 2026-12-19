import { describe, expect, it } from "vitest";
import { planImposition, planImpositionRun } from "./imposition";

const a4 = { sheetWidthMm: 210, sheetHeightMm: 297 };
const label = { labelWidthMm: 100, labelHeightMm: 50 };

describe("planImposition", () => {
  it("lays a label out in multiple columns and rows", () => {
    const plan = planImposition({ ...a4, ...label, marginMm: 2, gapXMm: 2, gapYMm: 2 });
    expect(plan.feasible).toBe(true);
    expect(plan.columns).toBe(2);
    expect(plan.rows).toBe(5);
    expect(plan.perSheet).toBe(10);
    expect(plan.rotation).toBe(0);
    expect(plan.placements).toHaveLength(10);
    const last = plan.placements[plan.placements.length - 1];
    expect(last).toMatchObject({ col: 1, row: 4, xMm: 104, yMm: 210, rotation: 0 });
  });

  it("rotates 90 degrees when that fits more labels", () => {
    // Without rotation: 100x50 on 210x297 -> 2 columns x 5 rows = 10.
    // Rotated: 50x100 -> 4 columns x 2 rows = 8, so rotation must lose.
    const wide = planImposition({ ...a4, ...label, marginMm: 2, gapXMm: 2, gapYMm: 2, allowRotate: true });
    expect(wide.rotation).toBe(0);
    // Now make the sheet short: rotation wins there.
    const short = planImposition({
      sheetWidthMm: 210,
      sheetHeightMm: 104,
      ...label,
      marginMm: 2,
      gapXMm: 2,
      gapYMm: 2,
      allowRotate: true,
    });
    expect(short.rotation).toBe(90);
    expect(short.columns).toBe(4);
    expect(short.rows).toBe(1);
  });

  it("optimizes margins only when that adds a slot", () => {
    // 3 x 70 mm labels need 210 mm: a 3 mm margin blocks the third column, 0 mm frees it.
    const cramped = planImposition({
      sheetWidthMm: 210,
      sheetHeightMm: 100,
      labelWidthMm: 70,
      labelHeightMm: 50,
      marginMm: 3,
      gapXMm: 0,
      gapYMm: 0,
      optimizeMargins: true,
      minMarginMm: 0,
    });
    expect(cramped.columns).toBe(3);
    expect(cramped.marginMm).toBe(0);

    const roomy = planImposition({
      sheetWidthMm: 210,
      sheetHeightMm: 297,
      labelWidthMm: 100,
      labelHeightMm: 50,
      marginMm: 2,
      gapXMm: 2,
      gapYMm: 2,
      optimizeMargins: true,
    });
    // Shrinking margins does not earn an 11th slot, so the requested margin survives.
    expect(roomy.marginMm).toBe(2);
    expect(roomy.perSheet).toBe(10);
  });

  it("honours explicit column and row counts within what fits", () => {
    const plan = planImposition({ ...a4, ...label, marginMm: 2, columns: 1, rows: null, gapXMm: 2, gapYMm: 2 });
    expect(plan.columns).toBe(1);
    expect(plan.rows).toBe(5);
    expect(plan.perSheet).toBe(5);
    const capped = planImposition({ ...a4, ...label, marginMm: 2, columns: 9 });
    expect(capped.columns).toBe(2);
  });

  it("reports no layout when the label cannot fit", () => {
    const plan = planImposition({ ...a4, labelWidthMm: 300, labelHeightMm: 400 });
    expect(plan.feasible).toBe(false);
    expect(plan.perSheet).toBe(0);
    expect(plan.placements).toEqual([]);
  });

  it("computes sheets and paper saving for a run", () => {
    const run = planImpositionRun({ ...a4, ...label, marginMm: 2, gapXMm: 2, gapYMm: 2 }, 23);
    expect(run.perSheet).toBe(10);
    expect(run.sheetsNeeded).toBe(3);
    expect(run.lastSheetCount).toBe(3);
    expect(run.savedSheets).toBe(20);
    expect(run.paperSavePct).toBeCloseTo((20 / 23) * 100, 5);
    const none = planImpositionRun({ ...a4, labelWidthMm: 300, labelHeightMm: 400 }, 23);
    expect(none.sheetsNeeded).toBe(0);
    expect(none.savedSheets).toBe(0);
    // Zero labels: no sheet is produced, so no sheet has a partial fill either.
    const empty = planImpositionRun({ ...a4, ...label, marginMm: 2, gapXMm: 2, gapYMm: 2 }, 0);
    expect(empty.sheetsNeeded).toBe(0);
    expect(empty.lastSheetCount).toBe(0);
    expect(empty.paperSavePct).toBe(0);
  });
});