import { describe, expect, it } from "vitest";
import { makeVariableValueOf } from "./variableFormula";
import { withExpressionDefaults } from "./textSourceExport";
import { resolveForRow } from "./variableBinding";
import type { Variable } from "../types/Variable";

const vars = (): Variable[] => [
  { id: "v1", name: "lot", fnNumber: 1, defaultValue: " ab-1 ", transforms: [{ type: "trim" }, { type: "upper" }] },
  {
    id: "v2",
    name: "label",
    fnNumber: 2,
    defaultValue: "",
    kind: "expr",
    formula: 'concat("LOT-", lot)',
    transforms: [{ type: "suffix", text: "!" }],
  },
];

describe("variable transform integration", () => {
  it("applies transforms to plain variables and formulas reading them", () => {
    const valueOf = makeVariableValueOf(vars(), (v) => v.defaultValue, "preview", new Date(2026, 0, 1));
    expect(valueOf("lot")).toBe("AB-1");
    expect(valueOf("label")).toBe("LOT-AB-1!");
  });

  it("resolves dataset rows through transforms", () => {
    const dataset = { headers: ["Lot"], rows: [[" x-1 "], [" y-2 "]] };
    const mapping = { bindings: { v1: "Lot" }, headerSnapshot: ["Lot"] };
    const list = vars();
    expect(resolveForRow("«lot»", 0, list, dataset, mapping, new Date(2026, 0, 1))).toBe("X-1");
    expect(resolveForRow("«label»", 1, list, dataset, mapping, new Date(2026, 0, 1))).toBe("LOT-Y-2!");
  });

  it("normalizes export defaults for transformed variables, not only expressions", () => {
    const defaults = withExpressionDefaults(vars(), undefined, new Date(2026, 0, 1));
    expect(defaults[0]?.defaultValue).toBe("AB-1");
    expect(defaults[1]?.defaultValue).toBe("LOT-AB-1!");
  });

  it("keeps the base variable untouched when there are no transforms or expressions", () => {
    const plain: Variable[] = [{ id: "v1", name: "a", fnNumber: 1, defaultValue: " A " }];
    expect(withExpressionDefaults(plain, undefined, new Date(2026, 0, 1))).toBe(plain);
  });
});