import { describe, expect, it } from "vitest";
import { makeVariableValueOf } from "./variableFormula";
import type { Variable } from "../types/Variable";

const base: Omit<Variable, "id" | "name" | "fnNumber"> = { defaultValue: "" };
let seq = 1;
const v = (name: string, patch: Partial<Variable>): Variable => ({
  ...base,
  id: `v${seq++}`,
  name,
  fnNumber: seq,
  ...patch,
});

describe("makeVariableValueOf", () => {
  it("computes an expression from another variable's default", () => {
    const variables = [
      v("SKU", { defaultValue: "AB-12" }),
      v("Batch", { defaultValue: "0007" }),
      v("Code", { kind: "expr", formula: 'concat(SKU, "-", Batch)', defaultValue: "fallback" }),
    ];
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue);
    expect(valueOf("Code")).toBe("AB-12-0007");
  });

  it("lets base() supply the cell, and keeps a plain variable untouched", () => {
    const variables = [
      v("SKU", { defaultValue: "default-sku" }),
      v("Label", { kind: "expr", formula: "upper(SKU)" }),
    ];
    const valueOf = makeVariableValueOf(variables, (x) => (x.name === "SKU" ? "row-1" : x.defaultValue));
    expect(valueOf("SKU")).toBe("row-1");
    expect(valueOf("Label")).toBe("ROW-1");
  });

  it("resolves a chain of expressions", () => {
    const variables = [
      v("A", { defaultValue: "x" }),
      v("B", { kind: "expr", formula: "upper(A)" }),
      v("C", { kind: "expr", formula: 'B + "!"' }),
    ];
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue);
    expect(valueOf("C")).toBe("X!");
  });

  it("falls back to the default on a cycle instead of hanging", () => {
    const variables = [
      v("A", { kind: "expr", formula: "B", defaultValue: "a-default" }),
      v("B", { kind: "expr", formula: "A", defaultValue: "b-default" }),
    ];
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue);
    expect(["a-default", "b-default"]).toContain(valueOf("A"));
  });

  it("falls back to the default when a formula references a missing field", () => {
    const variables = [v("A", { kind: "expr", formula: "Nope", defaultValue: "safe" })];
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue);
    expect(valueOf("A")).toBe("safe");
  });

  it("returns the marker in schema mode and undefined for unknown names", () => {
    const variables = [v("A", { kind: "expr", formula: '"x"', defaultValue: "d" })];
    const schema = makeVariableValueOf(variables, (x) => x.defaultValue, "schema");
    expect(schema("A")).toBe("«A»");
    expect(schema("Missing")).toBeUndefined();
  });

  it("uses the injected clock for date()", () => {
    const variables = [v("D", { kind: "expr", formula: 'date("yyyyMMdd")' })];
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue, "preview", new Date(2026, 10, 9));
    expect(valueOf("D")).toBe("20261109");
  });
});
