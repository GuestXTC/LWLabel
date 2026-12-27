import { describe, it, expect } from "vitest";
import type { LabelConfig } from "../types/LabelConfig";
import type { Page } from "../types/Group";
import type { Variable } from "../types/Variable";
import { generateMultiPageZPL } from "./zplGenerator";
import { conditionHoldsForVariables, pagePrintsFor, pagesForRow } from "./pageConditions";

const label: LabelConfig = { widthMm: 50, heightMm: 30, dpmm: 8 };
const variables: Variable[] = [
  { id: "v1", name: "grade", fnNumber: 1, defaultValue: "A" },
  { id: "v2", name: "vip", fnNumber: 2, defaultValue: "no" },
];

const text = (id: string, content: string) => ({
  id,
  type: "text" as const,
  x: 10,
  y: 10,
  rotation: 0,
  props: { content, fontHeight: 30 },
});

const pages: Page[] = [
  { objects: [text("p1", "GENERAL")] as never },
  {
    objects: [text("p2", "VIP")] as never,
    printCondition: {
      match: "all",
      rules: [{ id: "r1", variableId: "v1", op: "equals", value: "B" }],
    },
  },
  {
    objects: [text("p3", "EXPR")] as never,
    printCondition: { match: "all", rules: [], expression: 'matches(grade, "B") && vip == "yes"' },
  },
];

describe("conditional template pages", () => {
  it("evaluates a page condition against the effective variable values", () => {
    const page = pages[1]!;
    expect(pagePrintsFor(page, variables)).toBe(false);
    expect(pagePrintsFor(page, [{ ...variables[0]!, defaultValue: "B" }, variables[1]!])).toBe(true);
    // Pages without a condition always print.
    expect(pagePrintsFor(pages[0]!, variables)).toBe(true);
  });

  it("evaluates expressions with the same variables", () => {
    const expr = pages[2]!.printCondition!;
    expect(conditionHoldsForVariables(expr, variables)).toBe(false);
    expect(
      conditionHoldsForVariables(expr, [
        { ...variables[0]!, defaultValue: "B" },
        { ...variables[1]!, defaultValue: "yes" },
      ]),
    ).toBe(true);
  });

  it("selects pages per dataset record and keeps their document indexes", () => {
    const active = (grade: string, vip: string) => ({
      headers: ["grade", "vip"],
      records: [[grade, vip]],
      mapping: { bindings: { v1: "grade", v2: "vip" } },
    });
    expect(pagesForRow(pages, variables, active("A", "no")).map((p) => p.index)).toEqual([0]);
    expect(pagesForRow(pages, variables, active("B", "no")).map((p) => p.index)).toEqual([0, 1]);
    expect(pagesForRow(pages, variables, active("B", "yes")).map((p) => p.index)).toEqual([0, 1, 2]);
  });

  it("skips a page whose condition is false when generating multi-page ZPL", () => {
    const withValues = (grade: string, vip: string) => [
      { ...variables[0]!, defaultValue: grade },
      { ...variables[1]!, defaultValue: vip },
    ];
    const general = generateMultiPageZPL(label, pages, withValues("A", "no"));
    expect(general).toContain("GENERAL");
    expect(general).not.toContain("VIP");
    expect(general).not.toContain("EXPR");

    const both = generateMultiPageZPL(label, pages, withValues("B", "no"));
    expect(both).toContain("GENERAL");
    expect(both).toContain("VIP");
    expect(both).not.toContain("EXPR");

    const all = generateMultiPageZPL(label, pages, withValues("B", "yes"));
    expect(all.indexOf("GENERAL")).toBeLessThan(all.indexOf("VIP"));
    expect(all.indexOf("VIP")).toBeLessThan(all.indexOf("EXPR"));
  });

  it("emits nothing when every page is skipped", () => {
    const onlyConditional: Page[] = [pages[1]!];
    expect(generateMultiPageZPL(label, onlyConditional, [variables[0]!])).toBe("");
  });
});