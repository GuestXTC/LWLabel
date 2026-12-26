import { describe, expect, it } from "vitest";
import type { PrintFormDefinition } from "../types/PrintForm";
import {
  answersAfterPrint,
  applyFormAnswers,
  fieldOptions,
  mergeRememberedAnswers,
  orderedFormFields,
  validateFormAnswers,
  visibleFormFields,
} from "./printForm";
import type { Variable } from "../types/Variable";

const form: PrintFormDefinition = {
  fields: [
    { id: "f2", variableId: "v2", type: "text", required: true, options: [], order: 2, clearAfterPrint: true },
    { id: "f1", variableId: "v1", type: "select", required: true, options: ["A"], order: 1 },
    {
      id: "f3",
      variableId: "v3",
      type: "select",
      required: true,
      options: [],
      dependsOn: "f1",
      showWhen: "A",
      optionsByValue: { A: ["A1", "A2"], B: ["B1"] },
      order: 3,
    },
  ],
};

const vars: Variable[] = [
  { id: "v1", name: "type", fnNumber: 1, defaultValue: "A" },
  { id: "v2", name: "lot", fnNumber: 2, defaultValue: "L1" },
  { id: "v3", name: "size", fnNumber: 3, defaultValue: "" },
];

describe("print form enhancements", () => {
  it("orders fields by explicit order and keeps model order for ties", () => {
    expect(orderedFormFields(form).map((f) => f.id)).toEqual(["f1", "f2", "f3"]);
  });

  it("shows dependent fields only when the dependency matches", () => {
    expect(visibleFormFields(form, { f1: "A" }).map((f) => f.id)).toEqual(["f1", "f2", "f3"]);
    expect(visibleFormFields(form, { f1: "B" }).map((f) => f.id)).toEqual(["f1", "f2"]);
    expect(visibleFormFields(form, {}).map((f) => f.id)).toEqual(["f1", "f2"]);
  });

  it("returns linked dropdown options by dependency value", () => {
    const sizeField = form.fields[2];
    if (!sizeField) throw new Error("missing test field");
    expect(fieldOptions(sizeField, { f1: "A" })).toEqual(["A1", "A2"]);
    expect(fieldOptions(sizeField, { f1: "C" })).toEqual([]);
  });

  it("skips required validation for hidden fields but validates visible ones", () => {
    expect(validateFormAnswers(form, { f1: "B", f2: "L1" })).toEqual({});
    expect(validateFormAnswers(form, { f1: "A", f2: "L1" })).toEqual({ f3: "required" });
    expect(validateFormAnswers(form, { f1: "A", f2: "L1", f3: "A1" })).toEqual({});
  });

  it("applies only visible fields into variables", () => {
    const byId = new Map(applyFormAnswers(vars, form, { f1: "B", f2: "L2", f3: "B1" }).map((v) => [v.id, v.defaultValue]));
    expect(byId.get("v1")).toBe("B");
    expect(byId.get("v2")).toBe("L2");
    expect(byId.get("v3")).toBe(""); // hidden field ignored
  });

  it("clears only fields marked clearAfterPrint and merges remembered values", () => {
    const seeded = { f1: "A", f2: "L1", f3: "" };
    const next = answersAfterPrint(form, { f1: "B", f2: "L9", f3: "A1" }, seeded);
    expect(next).toEqual({ f1: "B", f2: "L1", f3: "A1" });
    expect(answersAfterPrint(form, { f1: "B", f2: "L9", f3: "A1" })).toEqual({ f1: "B", f2: "", f3: "A1" });
    expect(mergeRememberedAnswers(form, seeded, { f1: "B", f2: "OLD", stale: "x" })).toEqual({
      f1: "B",
      f2: "OLD",
      f3: "",
    });
  });
});