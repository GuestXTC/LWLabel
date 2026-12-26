import { describe, expect, it } from "vitest";
import type { Page } from "@lwlabel/core/types/Group";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { ColumnMapping, Variable } from "@lwlabel/core/types/Variable";
import { runLocalPreflight, type LocalPreflightState } from "./localPreflight";

const LABEL: LabelConfig = { widthMm: 50, heightMm: 30, dpmm: 8 };

const text = (content: string) => ({
  id: "t1",
  type: "text" as const,
  x: 20,
  y: 20,
  rotation: 0,
  width: 120,
  height: 40,
  props: { content, fontHeight: 24, fontWidth: 0, rotation: "N" as const },
});

const state = (variables: Variable[], extra: Partial<LocalPreflightState> = {}): LocalPreflightState => ({
  label: LABEL,
  pages: [{ objects: [text("«lot»")] }] as Page[],
  variables,
  columnMapping: null,
  dataset: null,
  ...extra,
});

describe("runLocalPreflight field rules", () => {
  it("blocks a default value violating an error-level rule", () => {
    const variables: Variable[] = [
      {
        id: "v1",
        name: "lot",
        fnNumber: 1,
        defaultValue: "12",
        validationRules: [{ type: "length", min: 3, max: 6 }],
      },
    ];
    const report = runLocalPreflight(state(variables));
    expect(report.ok).toBe(false);
    const issue = report.errors.find((i) => i.code === "fieldRuleViolation");
    expect(issue?.objectId).toBe("t1");
    expect(issue?.detail).toContain("lot = “12”");
  });

  it("reports the offending dataset row and blocks when a bound cell fails", () => {
    const variables: Variable[] = [
      {
        id: "v1",
        name: "lot",
        fnNumber: 1,
        defaultValue: "A01",
        validationRules: [{ type: "mask", mask: "A##" }],
      },
    ];
    const mapping: ColumnMapping = { bindings: { v1: "Lot" }, headerSnapshot: ["Lot"] };
    const report = runLocalPreflight(
      state(variables, {
        columnMapping: mapping,
        dataset: { headers: ["Lot"], rows: [["A01"], ["A02"], ["B1"]] },
      }),
    );
    expect(report.ok).toBe(false);
    const issue = report.errors.find((i) => i.code === "fieldRuleViolation");
    expect(issue?.detail).toContain("第 3 行");
    expect(issue?.detail).toContain("B1");
  });

  it("validates the transformed value rather than the raw cell", () => {
    const variables: Variable[] = [
      {
        id: "v1",
        name: "lot",
        fnNumber: 1,
        defaultValue: "7",
        transforms: [{ type: "pad", length: 3, fill: "0" }],
        validationRules: [{ type: "length", min: 3, max: 3 }],
      },
    ];
    const report = runLocalPreflight(state(variables));
    expect(report.ok).toBe(true);
    expect(report.errors.some((i) => i.code === "fieldRuleViolation")).toBe(false);
  });

  it("keeps warning-level rules non-blocking", () => {
    const variables: Variable[] = [
      {
        id: "v1",
        name: "lot",
        fnNumber: 1,
        defaultValue: "bad",
        validationRules: [{ type: "regex", pattern: "^[A-Z]+$", severity: "warning" }],
      },
    ];
    const report = runLocalPreflight(state(variables));
    expect(report.ok).toBe(true);
    expect(report.warnings.some((i) => i.code === "fieldRuleViolation")).toBe(true);
  });
});