import { describe, expect, it } from "vitest";
import { runPreflight, type PreflightDesignFile } from "./preflight.js";

/** 100 x 60 mm at 203 dpi: a page-wide box is 800 x 480 dots. */
const label = { widthMm: 100, heightMm: 60, dpmm: 8 };

const text = (id: string, content: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: "text",
  x: 5,
  y: 5,
  rotation: 0,
  props: { content, fontHeight: 30, fontWidth: 0, rotation: "N", ...extra },
});

const barcode = (id: string, content: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: "code128",
  x: 5,
  y: 200,
  rotation: 0,
  props: { content, height: 80, moduleWidth: 2, rotation: "N", ...extra },
});

const file = (objects: unknown[], extra: Partial<PreflightDesignFile> = {}): PreflightDesignFile => ({
  label,
  pages: [{ objects }],
  ...extra,
});

describe("runPreflight", () => {
  it("passes a clean design", () => {
    const report = runPreflight({ designFile: file([text("t1", "HELLO"), barcode("bc", "12345678")]) });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it("flags a required variable that the row leaves empty", () => {
    const report = runPreflight({
      designFile: file([text("t1", "«sn»")], { variables: [{ name: "sn", defaultValue: "A-001" }] }),
      data: { sn: "   " },
    });
    expect(report.ok).toBe(false);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0]).toMatchObject({ rule: "emptyField", code: "requiredFieldEmpty", level: "error", objectId: "t1" });
  });

  it("treats a supplied value as filled", () => {
    const report = runPreflight({
      designFile: file([text("t1", "«sn»")], { variables: [{ name: "sn", defaultValue: "A-001" }] }),
      data: { sn: "A-001" },
    });
    expect(report.errors).toEqual([]);
  });

  it("does not warn for an object outside the printable area", () => {
    const report = runPreflight({ designFile: file([{ ...text("far", "X"), x: 900 }]) });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it("expands a group instead of judging the container as an unknown type", () => {
    const report = runPreflight({
      designFile: file([{ id: "g", type: "group", x: 0, y: 0, rotation: 0, children: [text("inner", "X")] }]),
    });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("does not warn for a group child parked outside the label", () => {
    const report = runPreflight({
      designFile: file([{ id: "g", type: "group", x: 0, y: 0, rotation: 0, children: [{ ...text("far", "X"), x: 900 }] }]),
    });
    expect(report.ok).toBe(true);
    expect(report.errors.some((e) => e.rule === "offLabel")).toBe(false);
  });

  it("survives a malformed group with no children array", () => {
    const report = runPreflight({
      designFile: file([{ id: "g", type: "group", x: 0, y: 0, rotation: 0 }]),
    });
    expect(report.ok).toBe(true);
  });

  it("survives a malformed page whose objects are not an array", () => {
    const report = runPreflight({
      designFile: { label, pages: [{ objects: {} as unknown as never[] }] },
    });
    expect(report.ok).toBe(true);
  });

  it("ignores an object excluded from export", () => {
    const report = runPreflight({ designFile: file([{ ...text("far", "X"), x: 900, includeInExport: false }]) });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("ignores an excluded group and its whole subtree", () => {
    const report = runPreflight({
      designFile: file([{
        id: "g", type: "group", x: 0, y: 0, rotation: 0, includeInExport: false,
        children: [{ ...text("far", "X"), x: 900 }],
      }]),
    });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("does not require data for a variable no printed object uses", () => {
    const report = runPreflight({
      designFile: file([text("t1", "HELLO")], { variables: [{ name: "unused", defaultValue: "" }] }),
      data: { unused: "" },
    });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("does not require data for a variable only used inside an excluded group", () => {
    const report = runPreflight({
      designFile: file([{
        id: "g", type: "group", x: 0, y: 0, rotation: 0, includeInExport: false,
        children: [text("t1", "«lot»")],
      }], { variables: [{ name: "lot", defaultValue: "" }] }),
      data: { lot: "" },
    });
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("blocks a text block too narrow for its font", () => {
    const report = runPreflight({
      designFile: file([text("block", "WIDE CONTENT", { blockWidth: 6, fontHeight: 60 })]),
    });
    expect(report.ok).toBe(false);
    expect(report.errors.map((e) => e.code)).toContain("blockTooNarrow");
    expect(report.errors.find((e) => e.code === "blockTooNarrow")?.rule).toBe("oversize");
  });

  it("blocks a barcode whose modules are too small to scan", () => {
    const report = runPreflight({ designFile: file([barcode("bc", "12345678", { moduleWidth: 0.05 })]) });
    expect(report.ok).toBe(false);
    const issue = report.errors.find((e) => e.code === "barcodeTooSmall");
    expect(issue?.rule).toBe("barcodeUnscannable");
  });

  it("blocks an ean13 whose check digit does not match", () => {
    const report = runPreflight({
      designFile: file([{ id: "ean", type: "ean13", x: 5, y: 300, rotation: 0, props: { content: "5901234123450", height: 80 } }]),
    });
    expect(report.ok).toBe(false);
    expect(report.errors.map((e) => e.code)).toContain("checkDigitMismatch");
  });

  it("warns when the device dpi is not a whole multiple of the template's", () => {
    const report = runPreflight({
      designFile: file([text("t1", "HELLO")]),
      printer: { dpi: 300 },
    });
    expect(report.ok).toBe(true);
    expect(report.warnings.map((w) => w.code)).toContain("resolutionMismatch");
  });

  it("accepts a whole-multiple dpi", () => {
    const report = runPreflight({ designFile: file([text("t1", "HELLO")]), printer: { dpi: 406 } });
    expect(report.warnings.map((w) => w.code)).not.toContain("resolutionMismatch");
  });

  it("warns when the design cuts but the device declares no cutter", () => {
    const report = runPreflight({
      designFile: file([text("t1", "HELLO")], { label: { ...label, hostCommands: ["^CN1"] } }),
      printer: { dpi: 203, features: [] },
    });
    expect(report.ok).toBe(true);
    expect(report.warnings.map((w) => w.code)).toContain("missingPrinterCapability");
  });

  it("stays quiet when the device declares the cutter", () => {
    const report = runPreflight({
      designFile: file([text("t1", "HELLO")], { label: { ...label, hostCommands: ["^CN1"] } }),
      printer: { dpi: 203, features: ["cutter"] },
    });
    expect(report.warnings.map((w) => w.code)).not.toContain("missingPrinterCapability");
  });

  it("reports the page an object sits on", () => {
    const report = runPreflight({
      designFile: {
        label,
        pages: [
          { objects: [] },
          { objects: [text("far", "WIDE CONTENT", { fontHeight: 60, blockWidth: 6 })] },
        ],
      },
    });
    expect(report.errors[0]).toMatchObject({ objectId: "far", pageIndex: 1 });
  });

  it("skips the data rule when no row is given", () => {
    const report = runPreflight({ designFile: file([text("t1", "«sn»")], { variables: [{ name: "sn", defaultValue: "A-001" }] }) });
    expect(report.errors).toEqual([]);
  });

  it("uses the caller's measured barcode footprint", () => {
    const designFile: PreflightDesignFile = {
      label: { widthMm: 50, heightMm: 30, dpmm: 8 },
      pages: [{ objects: [{ ...barcode("bc", "12345678"), x: 310, y: 50 }] }],
    };
    // Default 300-dot box is off-label and ignored; the measured 80-dot box
    // fits inside and exposes the insufficient 5-module quiet zone.
    const fallback = runPreflight({ designFile });
    expect(fallback.ok).toBe(true);
    expect(fallback.warnings).toEqual([]);
    const report = runPreflight({
      designFile,
      measured: {
        bc: { width: 80, height: 80, uprightBarWDots: 80, uprightBarHDots: 80 },
      },
    });
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.code === "barcodeQuietZone" && e.objectId === "bc")).toBe(true);
  });
});
