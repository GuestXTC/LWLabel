import { describe, expect, it } from "vitest";
import type { Page } from "@lwlabel/core/types/Group";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { ColumnMapping } from "@lwlabel/core/types/Variable";
import { clampDelta, rowValuesFor, runLocalPreflight, type LocalPreflightState } from "./localPreflight";

const LABEL: LabelConfig = { widthMm: 50, heightMm: 30, dpmm: 8 };

const text = (x: number, content = "A") => ({
  id: "t1",
  type: "text" as const,
  x,
  y: 20,
  rotation: 0,
  width: 80,
  height: 40,
  props: { content, fontHeight: 30, fontWidth: 0, rotation: "N" as const },
});

const state = (pages: Page[], extra: Partial<LocalPreflightState> = {}): LocalPreflightState => ({
  label: LABEL,
  pages,
  variables: [],
  columnMapping: null,
  dataset: null,
  ...extra,
});

describe("runLocalPreflight", () => {
  it("passes a clean label", () => {
    const report = runLocalPreflight(state([{ objects: [text(10)] }]));
    expect(report.ok).toBe(true);
    expect(report.errors).toHaveLength(0);
  });

  it("does not warn for an object hanging off the right edge", () => {
    const report = runLocalPreflight(state([{ objects: [text(999)] }]));
    expect(report.ok).toBe(true);
    expect(report.errors.some((i) => i.rule === "offLabel")).toBe(false);
    expect(report.warnings.some((i) => i.rule === "offLabel")).toBe(false);
  });

  it("expands a group instead of judging the container as an unknown type", () => {
    const report = runLocalPreflight(state([{
      objects: [{ id: "g1", type: "group" as const, x: 0, y: 0, rotation: 0, children: [text(10)] }],
    }]));
    expect(report.ok).toBe(true);
    expect(report.errors.some((i) => i.code === "unknownType")).toBe(false);
  });

  it("does not warn for a group child parked outside the label", () => {
    const report = runLocalPreflight(state([{
      objects: [{ id: "g1", type: "group" as const, x: 0, y: 0, rotation: 0, children: [text(999)] }],
    }]));
    expect(report.ok).toBe(true);
    expect(report.errors.some((i) => i.rule === "offLabel")).toBe(false);
  });

  it("ignores objects excluded from export", () => {
    const report = runLocalPreflight(state([{ objects: [{ ...text(999), includeInExport: false }] }]));
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("ignores an excluded group and its whole subtree", () => {
    const report = runLocalPreflight(state([{
      objects: [{
        id: "g1", type: "group" as const, x: 0, y: 0, rotation: 0, includeInExport: false,
        children: [text(999)],
      }],
    }]));
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("blocks an injected variable with an empty value", () => {
    const report = runLocalPreflight(state([{ objects: [text(20, "«sn»")] }], {
      variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "" }],
    }));
    expect(report.errors.some((i) => i.code === "requiredFieldEmpty")).toBe(true);
  });

  it("honors the saved mapping when checking row values", () => {
    const mapping: ColumnMapping = { bindings: { v1: "Serial" }, headerSnapshot: ["Serial"] };
    const report = runLocalPreflight(state([{ objects: [text(20, "«sn»")] }], {
      variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "D-1" }],
      columnMapping: mapping,
      dataset: { headers: ["Serial"], rows: [[""], ["D-2"]] },
    }));
    const issue = report.errors.find((i) => i.code === "requiredFieldEmpty");
    expect(issue?.detail).toContain("第 1 行");
  });

  it("reports a density mismatch as a warning, not an error", () => {
    const report = runLocalPreflight(state([{ objects: [text(10)] }]), { dpi: 300 });
    expect(report.ok).toBe(true);
    expect(report.warnings.some((i) => i.rule === "dpiMismatch")).toBe(true);
  });

  it("uses the rendered barcode footprint for quiet-zone checks", () => {
    const barcode = {
      id: "bc1",
      type: "code128" as const,
      x: 310,
      y: 50,
      rotation: 0,
      props: {
        content: "12345678",
        height: 80,
        moduleWidth: 2,
        printInterpretation: true,
        printInterpretationAbove: false,
        checkDigit: false,
        rotation: "N" as const,
      },
    };
    // 50×30 mm at 8 dpmm = 400×240 dots. The 300-dot registry default would
    // spill past the right edge (and off-label is ignored); the squeezed
    // 80-dot render leaves only 10 dots (5 modules) of quiet zone.
    const fallback = runLocalPreflight(state([{ objects: [barcode] }]));
    expect(fallback.errors.some((i) => i.code === "barcodeQuietZone")).toBe(false);
    const measured = new Map([["bc1", {
      width: 80,
      height: 80,
      uprightBarWDots: 80,
      uprightBarHDots: 80,
    }]]);
    const report = runLocalPreflight(state([{ objects: [barcode] }]), undefined, measured);
    expect(report.errors.some((i) => i.code === "barcodeQuietZone" && i.objectId === "bc1")).toBe(true);
  });
});

describe("rowValuesFor", () => {
  it("uses the default when nothing is bound, even if a column shares the variable name", () => {
    const values = rowValuesFor(
      {
        variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "DEF-1" }],
        columnMapping: null,
        dataset: { headers: ["sn"], rows: [["FROM-CSV"]] },
      },
      ["FROM-CSV"],
    );
    expect(values.sn).toBe("DEF-1");
  });

  it("reads the bound column when the mapping names one", () => {
    const values = rowValuesFor(
      {
        variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "DEF-1" }],
        columnMapping: { bindings: { v1: "Serial" }, headerSnapshot: ["Serial"] },
        dataset: { headers: ["Serial"], rows: [["A-2"]] },
      },
      ["A-2"],
    );
    expect(values.sn).toBe("A-2");
  });
});

describe("clampDelta", () => {
  const width = 400;
  const height = 240;

  it("does not move a box already inside", () => {
    expect(clampDelta({ x: 20, y: 20, width: 100, height: 40 }, width, height)).toEqual({ dx: 0, dy: 0 });
  });

  it("pulls a box back from the right and bottom edges", () => {
    expect(clampDelta({ x: 380, y: 230, width: 100, height: 60 }, width, height)).toEqual({ dx: -80, dy: -50 });
  });

  it("left-aligns a box wider than the label", () => {
    expect(clampDelta({ x: -10, y: 10, width: 500, height: 40 }, width, height)).toEqual({ dx: 10, dy: 0 });
  });
});
