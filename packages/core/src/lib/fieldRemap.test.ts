import { describe, expect, it } from "vitest";
import { fuzzyHeaderScore, remapColumnMapping } from "./fieldRemap";

const vars = (...names: string[]) => names.map((name, i) => ({ id: `v${i + 1}`, name }));

describe("remapColumnMapping", () => {
  it("keeps exact normalised matches authoritative", () => {
    const report = remapColumnMapping(vars("sku", "productCode"), ["SKU", "Product Code"]);
    expect(report.bindings).toEqual({ v1: "SKU", v2: "Product Code" });
    expect(report.matches.every((m) => m.kind === "exact")).toBe(true);
  });

  it("matches conservative fuzzy candidates after exact matches", () => {
    const report = remapColumnMapping(vars("sku", "customer"), ["Customer Name", "SKU"]);
    expect(report.bindings).toEqual({ v1: "SKU", v2: "Customer Name" });
    expect(report.matches.find((m) => m.variableId === "v2")?.kind).toBe("fuzzy");
    expect(fuzzyHeaderScore("customer", "Customer Name")).toBeGreaterThan(0.72);
  });

  it("matches token overlaps and near spellings", () => {
    expect(fuzzyHeaderScore("productCode", "Product-Code")).toBe(1);
    expect(fuzzyHeaderScore("serialNumber", "serial_number")).toBe(1);
    expect(fuzzyHeaderScore("qty", "Quantity")).toBeLessThan(0.72);
    expect(fuzzyHeaderScore("sn", "sn")).toBe(1);
    expect(fuzzyHeaderScore("sn", "snx")).toBe(0); // short names do not fuzzy-match
  });

  it("does not guess between two near-equal headers", () => {
    const report = remapColumnMapping(vars("customer"), ["Customer Code", "Customer Name"]);
    expect(report.bindings).toEqual({});
    expect(report.ambiguousVariables).toEqual(["v1"]);
    expect(report.unmatchedVariables).toEqual([]);
  });

  it("lists variables that have no plausible match", () => {
    const report = remapColumnMapping(vars("sku", "batch"), ["SKU", "totally-unrelated"]);
    expect(report.bindings).toEqual({ v1: "SKU" });
    expect(report.unmatchedVariables).toEqual(["v2"]);
    expect(report.ambiguousVariables).toEqual([]);
  });

  it("uses each header at most once", () => {
    const report = remapColumnMapping(vars("customer", "client"), ["Customer Name"]);
    expect(Object.values(report.bindings).filter((h) => h === "Customer Name")).toHaveLength(1);
    expect(report.unmatchedVariables).toHaveLength(1);
  });
});