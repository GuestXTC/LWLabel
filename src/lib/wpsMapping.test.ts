import { describe, expect, it } from "vitest";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { Variable } from "@lwlabel/core/types/Variable";
import { autoBindings, cellText, headerName, matchKey, normalizeWpsTable, templateSummary } from "./wpsMapping";

const variable = (id: string, name: string, extra: Partial<Variable> = {}): Variable => ({
  id,
  name,
  fnNumber: 1,
  defaultValue: "",
  ...extra,
});

describe("cellText", () => {
  it("keeps text, spells numbers and booleans, blanks nullish values", () => {
    expect(cellText("A-001")).toBe("A-001");
    expect(cellText(12.5)).toBe("12.5");
    expect(cellText(true)).toBe("TRUE");
    expect(cellText(null)).toBe("");
    expect(cellText(undefined)).toBe("");
    expect(cellText(Number.NaN)).toBe("");
  });
});

describe("normalizeWpsTable", () => {
  it("trims headers, names blank columns and keeps duplicates unique", () => {
    const used = new Set<string>();
    expect(headerName(" 料号 ", 0, used)).toBe("料号");
    expect(headerName("料号", 1, used)).toBe("料号_2");
    expect(headerName("", 2, used)).toBe("列3");
    expect(headerName("  ", 3, used)).toBe("列4");
  });

  it("pads short rows, trims long ones, drops all-blank rows and counts them", () => {
    const table = normalizeWpsTable(
      ["料号", "品名", "数量"],
      [
        ["A-001", "螺丝"],
        ["", "", ""],
        ["B-002", "螺母", 25, "ignored"],
      ],
    );
    expect(table.headers).toEqual(["料号", "品名", "数量"]);
    expect(table.rows).toEqual([
      ["A-001", "螺丝", ""],
      ["B-002", "螺母", "25"],
    ]);
    expect(table.skipped).toBe(1);
  });

  it("derives columns from the widest row when the header row is empty", () => {
    const table = normalizeWpsTable([], [["x", "y"]]);
    expect(table.headers).toEqual(["列1", "列2"]);
    expect(table.rows).toEqual([["x", "y"]]);
  });
});

describe("matchKey / autoBindings", () => {
  it("normalises width, case, spaces and separators", () => {
    expect(matchKey("  料 号_A-1 ")).toBe(matchKey("料号a1"));
    expect(matchKey("ＣＯＤＥ")).toBe("code");
  });

  it("binds exact names then normalised names", () => {
    const bindings = autoBindings(
      [variable("v1", "料号"), variable("v2", "品名"), variable("v3", "数量")],
      ["品 名", "料号", "备注"],
    );
    expect(bindings).toEqual({ v1: "料号", v2: "品 名" });
  });

  it("lets explicit overrides win by variable id or name, and ignores unknown columns", () => {
    const bindings = autoBindings(
      [variable("v1", "料号"), variable("v2", "品名")],
      ["料号", "品名", "编码"],
      { v1: "编码", 品名: "不存在" },
    );
    expect(bindings).toEqual({ v1: "编码", v2: "品名" });
  });

  it("never binds expression variables", () => {
    const bindings = autoBindings(
      [variable("v1", "料号"), variable("v2", "料号", { kind: "expr", formula: "upper(料号)" })],
      ["料号"],
    );
    expect(bindings).toEqual({ v1: "料号" });
  });
});

describe("templateSummary", () => {
  const designText = serializeDesign(
    { widthMm: 50, heightMm: 40, dpmm: 8 } as LabelConfig,
    [{ objects: [] }],
    [variable("v1", "料号", { defaultValue: "A-000" }), variable("v2", "合计", { kind: "expr", formula: "1+1" })],
  );

  it("summarises label size, dpi and printable variables", () => {
    const summary = templateSummary("箱唛/外箱.lw", designText, 1700000000000);
    expect(summary).toMatchObject({
      path: "箱唛/外箱.lw",
      name: "外箱",
      folder: "/箱唛",
      widthMm: 50,
      heightMm: 40,
      dpi: 203,
      modifiedMs: 1700000000000,
    });
    expect(summary.variables).toEqual([{ id: "v1", name: "料号", defaultValue: "A-000" }]);
    expect(summary.error).toBeUndefined();
  });

  it("matches the reported dpi to the label density", () => {
    const dense = serializeDesign({ widthMm: 100, heightMm: 70, dpmm: 12 } as LabelConfig, [{ objects: [] }], []);
    expect(templateSummary("a.lw", dense, null).dpi).toBe(305);
  });

  it("reports invalid files instead of throwing", () => {
    const summary = templateSummary("坏文件.lw", "not json", null);
    expect(summary.name).toBe("坏文件");
    expect(summary.variables).toEqual([]);
    expect(summary.error).toBeTruthy();
  });
});