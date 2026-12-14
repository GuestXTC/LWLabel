// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { useLabelStore } from "../store/labelStore";
import { autoFixableIssues, applyAutoFixes } from "./preflightFix";
import type { PreflightReport } from "./preflightApi";

const offLabelReport: PreflightReport = {
  ok: false,
  errors: [{ rule: "offLabel", code: "offLabelOutside", level: "error", message: "off", objectId: "t1", pageIndex: 0 }],
  warnings: [],
};

beforeEach(() => {
  useLabelStore.setState({
    label: { widthMm: 50, heightMm: 30, dpmm: 8 },
    pages: [{
      objects: [{
        id: "t1",
        type: "text",
        x: 999,
        y: 20,
        rotation: 0,
        props: { content: "A", fontHeight: 30, fontWidth: 0, rotation: "N" },
      }],
    }],
    variables: [],
    dataset: null,
    columnMapping: null,
    currentPageIndex: 0,
  });
});

describe("print preflight repair", () => {
  it("only offers geometry findings for automatic repair", () => {
    const report: PreflightReport = {
      ok: false,
      errors: [
        ...offLabelReport.errors,
        { rule: "barcodeUnscannable", code: "barcodeTooSmall", level: "error", message: "small", objectId: "b1" },
      ],
      warnings: [{ rule: "dpiMismatch", code: "resolutionMismatch", level: "warn", message: "dpi" }],
    };
    expect(autoFixableIssues(report).map((i) => i.objectId)).toEqual(["t1"]);
  });

  it("moves an off-label object back inside the page", () => {
    expect(applyAutoFixes(offLabelReport)).toBe(1);
    const object = useLabelStore.getState().pages[0]?.objects[0];
    expect(object?.x).toBeLessThan(400);
  });

  it("leaves an already-inside object alone", () => {
    const inside: PreflightReport = {
      ...offLabelReport,
      errors: [{ ...offLabelReport.errors[0]!, objectId: "t1" }],
    };
    useLabelStore.setState({
      pages: [{
        objects: [{
          id: "t1", type: "text", x: 10, y: 10, rotation: 0,
          props: { content: "A", fontHeight: 30, fontWidth: 0, rotation: "N" },
        }],
      }],
    });
    expect(applyAutoFixes(inside)).toBe(0);
  });
});
