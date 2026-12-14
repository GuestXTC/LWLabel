import { describe, it, expect } from "vitest";
import { sharedSize, sizeChange, supportsSizeKey, type BatchTarget } from "./batchEdit";
import type { PropSpec } from "../types/propSpec";

const sizeSpecs: Record<string, PropSpec> = {
  width: { type: "number", scale: "dots", min: 1 },
  height: { type: "number", scale: "dots", min: 1 },
};
const textSpecs: Record<string, PropSpec> = {
  fontHeight: { type: "number", scale: "dots" },
};

const target = (
  id: string,
  props: Record<string, unknown>,
  specs: Record<string, PropSpec> = sizeSpecs,
  locked = false,
): BatchTarget => ({ id, props, specs, locked });

describe("supportsSizeKey", () => {
  it("accepts a type that declares the numeric prop", () => {
    expect(supportsSizeKey(sizeSpecs, "width")).toBe(true);
    expect(supportsSizeKey(sizeSpecs, "height")).toBe(true);
  });

  it("rejects a type without that prop, and a non-number prop", () => {
    expect(supportsSizeKey(textSpecs, "width")).toBe(false);
    expect(supportsSizeKey({ width: { type: "string" } }, "width")).toBe(false);
  });
});

describe("sizeChange", () => {
  it("writes a rounded value", () => {
    expect(sizeChange(target("a", { width: 100 }), "width", 150.6)).toEqual({ props: { width: 151 } });
  });

  it("returns null when the value is already set", () => {
    expect(sizeChange(target("a", { width: 150 }), "width", 150)).toBeNull();
  });

  it("clamps into the wire domain", () => {
    expect(sizeChange(target("a", {}), "width", 0)).toEqual({ props: { width: 1 } });
    const capped = { width: { type: "number", scale: "dots", max: 500 } } as Record<string, PropSpec>;
    expect(sizeChange(target("a", {}, capped), "width", 900)).toEqual({ props: { width: 500 } });
  });

  it("refuses locked targets", () => {
    expect(sizeChange(target("a", { width: 10 }, sizeSpecs, true), "width", 200)).toBeNull();
  });

  it("refuses types that don't declare the prop", () => {
    expect(sizeChange(target("a", { fontHeight: 30 }, textSpecs), "width", 200)).toBeNull();
  });

  it("refuses non-finite input", () => {
    expect(sizeChange(target("a", {}), "width", Number.NaN)).toBeNull();
  });
});

describe("sharedSize", () => {
  it("returns the common value across targets", () => {
    expect(sharedSize([target("a", { width: 80 }), target("b", { width: 80 })], "width")).toBe(80);
  });

  it("returns null when the selection disagrees", () => {
    expect(sharedSize([target("a", { width: 80 }), target("b", { width: 90 })], "width")).toBeNull();
  });

  it("skips targets that don't support the prop", () => {
    expect(sharedSize([target("a", { width: 80 }), target("b", { fontHeight: 30 }, textSpecs)], "width")).toBe(80);
  });
});
