import { describe, it, expect } from "vitest";
import { generateZPL } from "./zplGenerator";
import { importZplText } from "./zplImportService";
import { getAllLeaves, type LabelObject } from "../types/Group";
import type { PrintCondition } from "../types/PrintCondition";
import type { LabelConfig } from "../types/LabelConfig";
import type { Variable } from "../types/Variable";

const label: LabelConfig = { widthMm: 60, heightMm: 40, dpmm: 8 };

function textAt(content: string, x: number): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture");
  const { dirty: _dirty, ...plain } = leaf;
  return { ...plain, x, props: { ...leaf.props, content } } as LabelObject;
}

const variable = (defaultValue: string): Variable => ({ id: "v1", name: "grade", fnNumber: 1, defaultValue });

const cond: PrintCondition = {
  match: "all",
  rules: [{ id: "r1", variableId: "v1", op: "equals", value: "A" }],
};

describe("conditional print at the generator seam", () => {
  it("emits the conditional object when the predicate holds", () => {
    const conditional = { ...textAt("special", 20), printCondition: cond };
    const out = generateZPL(label, [textAt("always", 120), conditional], [variable("A")]);
    expect(out).toContain("^FDspecial^FS");
    expect(out).toContain("^FDalways^FS");
  });

  it("omits the conditional object when the predicate fails", () => {
    const conditional = { ...textAt("special", 20), printCondition: cond };
    const out = generateZPL(label, [textAt("always", 120), conditional], [variable("B")]);
    expect(out).not.toContain("^FDspecial^FS");
    expect(out).toContain("^FDalways^FS");
  });

  it("hides an object on an empty-value rule", () => {
    const emptyCond: PrintCondition = {
      match: "all",
      rules: [{ id: "r1", variableId: "v1", op: "notEmpty", value: "" }],
    };
    const conditional = { ...textAt("special", 20), printCondition: emptyCond };
    const hidden = generateZPL(label, [conditional], [variable("")]);
    expect(hidden).not.toContain("^FDspecial^FS");
    const shown = generateZPL(label, [conditional], [variable("x")]);
    expect(shown).toContain("^FDspecial^FS");
  });
});
