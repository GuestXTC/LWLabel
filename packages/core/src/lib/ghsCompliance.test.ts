import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GHS_PICTOGRAM_CODES,
  GHS_PICTOGRAMS,
  GHS_SAMPLE_DATA,
  parseVolumeMl,
  validateGhsLabel,
} from "./ghsCompliance";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

describe("GHS pictogram pack", () => {
  it("ships nine unique pictograms with existing SVG files", () => {
    expect(GHS_PICTOGRAMS).toHaveLength(9);
    expect(new Set(GHS_PICTOGRAM_CODES).size).toBe(9);
    for (const pictogram of GHS_PICTOGRAMS) {
      const file = resolve(repoRoot, "public", pictogram.file);
      expect(existsSync(file), pictogram.file).toBe(true);
      const svg = readFileSync(file, "utf8");
      expect(svg).toContain("<polygon");
      expect(svg).toContain("#d0021b");
      expect(svg).toContain('viewBox="0 0 100 100"');
      expect(svg).not.toContain("<path");
    }
  });
});

describe("validateGhsLabel", () => {
  it("accepts the complete sample label", () => {
    const result = validateGhsLabel(GHS_SAMPLE_DATA, { now: new Date("2026-12-27T00:00:00Z") });
    expect(result.valid).toBe(true);
    expect(result.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(result.normalized.signalWord).toBe("danger");
    expect(result.normalized.hCodes).toEqual(["H225", "H319", "H336"]);
    expect(result.normalized.pCodes).toEqual(["P210", "P233", "P280", "P305+P351+P338"]);
    expect(result.normalized.pictograms).toEqual(["GHS02", "GHS07"]);
    expect(result.summary).toContain("通过");
  });

  it("accepts string input, Chinese signal words and spaced P-code sums", () => {
    const result = validateGhsLabel({
      productName: "清洗剂",
      supplier: "示例化工",
      signalWord: "警告",
      hCodes: "H315, h319",
      pCodes: "P264, P305 + P351 + P338",
      pictograms: "ghs7; GHS02; GHS02",
      emergencyPhone: "12345",
    });
    expect(result.valid).toBe(true);
    expect(result.normalized.signalWord).toBe("warning");
    expect(result.normalized.hCodes).toEqual(["H315", "H319"]);
    expect(result.normalized.pCodes).toEqual(["P264", "P305+P351+P338"]);
    expect(result.normalized.pictograms).toEqual(["GHS07", "GHS02"]);
    expect(result.issues.some((issue) => issue.code === "pictogram-many")).toBe(false);
  });

  it("reports missing identifiers, codes and unknown values", () => {
    const result = validateGhsLabel({
      signalWord: "Danger",
      hCodes: ["H225", "BAD"],
      pCodes: ["P999+Q1"],
      pictograms: ["GHS10", "GHS02"],
      expiryDate: "2026-02-30",
    });
    expect(result.valid).toBe(false);
    const codes = result.issues.map((issue) => issue.code);
    expect(codes).toContain("product-name-required");
    expect(codes).toContain("supplier-required");
    expect(codes).toContain("h-code-format");
    expect(codes).toContain("p-code-format");
    expect(codes).toContain("pictogram-unknown");
    expect(codes).toContain("expiry-date-invalid");
    expect(codes).toContain("emergency-phone-missing");
    expect(result.normalized.pictograms).toEqual(["GHS02"]);
  });

  it("flags unknown signal words and no-hazard labels that still carry hazard info", () => {
    const result = validateGhsLabel({
      productName: "水",
      supplier: "水厂",
      signalWord: "无",
      hCodes: "H200",
      pictograms: "GHS02",
    });
    expect(result.normalized.signalWord).toBe("none");
    expect(result.issues.some((issue) => issue.code === "no-hazard-with-hazard-info")).toBe(true);
    const bad = validateGhsLabel({ productName: "x", supplier: "y", signalWord: "slightly" });
    expect(bad.valid).toBe(false);
    expect(bad.issues.some((issue) => issue.code === "signal-word-unknown")).toBe(true);
  });

  it("accepts snake_case ERP fields and reports small-package info", () => {
    const result = validateGhsLabel({
      product_name: "消毒液",
      product_code: "NA-001",
      signal_word: "警告",
      h_codes: ["H315", "H319"],
      p_codes: ["P264", "P305+P351+P338"],
      pictograms: ["GHS07"],
      supplier: "示例化工",
      emergency_phone: "+86-512-0000-0001",
      net_content: "100 mL",
      expiry_date: "2027-06-30",
    });
    expect(result.valid).toBe(true);
    expect(result.normalized.smallPackage).toBe(true);
    expect(result.issues.some((issue) => issue.code === "small-package-relief")).toBe(true);
  });

  it("parses volumes and reports small-package relief as info only", () => {
    expect(parseVolumeMl("500 mL")).toBe(500);
    expect(parseVolumeMl("1 L")).toBe(1000);
    expect(parseVolumeMl("125ml")).toBe(125);
    expect(parseVolumeMl("200 g")).toBeNull();
    const result = validateGhsLabel({ ...GHS_SAMPLE_DATA, netContent: "100 mL" });
    expect(result.valid).toBe(true);
    expect(result.normalized.smallPackage).toBe(true);
    expect(result.issues.some((issue) => issue.severity === "info" && issue.code === "small-package-relief")).toBe(true);
  });
});