import { describe, expect, it } from "vitest";
import { inputModeOf, switchFieldInputMode } from "./inputMode";
import type { ColumnMapping, Variable } from "../types/Variable";

const baseVariable = (): Variable => ({
  id: "v1",
  name: "lot",
  fnNumber: 1,
  defaultValue: "LOT-A",
  transforms: [{ type: "trim" }, { type: "upper" }],
  validationRules: [{ type: "length", min: 1, max: 20 }],
});

describe("field input mode switch", () => {
  it("detects the current input mode", () => {
    const mapping: ColumnMapping = { bindings: { v1: "Batch" }, headerSnapshot: ["Batch"] };
    expect(inputModeOf(baseVariable(), mapping)).toBe("database");
    expect(inputModeOf({ ...baseVariable(), prompt: "Enter lot" }, null)).toBe("manual");
    expect(inputModeOf(baseVariable(), null)).toBe("constant");
  });

  it("switches constant -> database -> manual -> constant while preserving transforms and rules", () => {
    const original = baseVariable();
    const toDb = switchFieldInputMode(original, null, "database", { column: "Batch" });
    expect(toDb.variable).toBe(original);
    expect(toDb.columnMapping?.bindings).toEqual({ v1: "Batch" });
    expect(inputModeOf(toDb.variable, toDb.columnMapping)).toBe("database");

    const toManual = switchFieldInputMode(toDb.variable, toDb.columnMapping, "manual");
    expect(toManual.columnMapping?.bindings).toEqual({});
    expect(toManual.variable.prompt).toBe("lot");
    expect(toManual.variable.transforms).toEqual(original.transforms);
    expect(toManual.variable.validationRules).toEqual(original.validationRules);
    expect(inputModeOf(toManual.variable, toManual.columnMapping)).toBe("manual");

    const toConstant = switchFieldInputMode(toManual.variable, toManual.columnMapping, "constant", {
      defaultValue: "FIXED",
    });
    expect(toConstant.variable.prompt).toBeUndefined();
    expect(toConstant.variable.defaultValue).toBe("FIXED");
    expect(toConstant.variable.transforms).toEqual(original.transforms);
    expect(toConstant.variable.validationRules).toEqual(original.validationRules);
    expect(inputModeOf(toConstant.variable, toConstant.columnMapping)).toBe("constant");
  });

  it("does not clear another variable's binding and does not mutate inputs", () => {
    const mapping: ColumnMapping = { bindings: { v1: "Batch", v2: "Qty" }, headerSnapshot: ["Batch", "Qty"] };
    const variable = baseVariable();
    const next = switchFieldInputMode(variable, mapping, "manual");
    expect(mapping.bindings).toEqual({ v1: "Batch", v2: "Qty" });
    expect(next.columnMapping?.bindings).toEqual({ v2: "Qty" });
    expect(variable.prompt).toBeUndefined();
  });

  it("reports changed=false when switching to the same mode", () => {
    const variable = { ...baseVariable(), prompt: "lot" };
    const result = switchFieldInputMode(variable, null, "manual");
    expect(result.changed).toBe(false);
  });
});