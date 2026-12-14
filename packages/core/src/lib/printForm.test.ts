import { describe, it, expect } from "vitest";
import type { Variable } from "../types/Variable";
import type { PrintFormDefinition } from "../types/PrintForm";
import {
  applyFormAnswers,
  availableVariablesForForm,
  initialFormAnswers,
  sanitisePrintForm,
  validateFormAnswers,
} from "./printForm";

const variable = (id: string, defaultValue = ""): Variable => ({
  id,
  name: id,
  fnNumber: Number(id.replace("v", "")),
  defaultValue,
});

const form = (...fields: PrintFormDefinition["fields"]): PrintFormDefinition => ({ fields });

describe("initialFormAnswers", () => {
  it("seeds each field with its variable default", () => {
    const vars = [variable("v1", "AAA"), variable("v2", "BBB")];
    const def = form(
      { id: "f1", variableId: "v1", type: "text", required: false, options: [] },
      { id: "f2", variableId: "v2", type: "text", required: false, options: [] },
    );
    expect(initialFormAnswers(def, vars)).toEqual({ f1: "AAA", f2: "BBB" });
  });

  it("uses an empty string for a missing variable", () => {
    const def = form({ id: "f1", variableId: "gone", type: "text", required: false, options: [] });
    expect(initialFormAnswers(def, [variable("v1")])).toEqual({ f1: "" });
  });
});

describe("validateFormAnswers", () => {
  it("requires a non-empty answer for a required textual field", () => {
    const def = form(
      { id: "f1", variableId: "v1", type: "text", required: true, options: [] },
      { id: "f2", variableId: "v2", type: "number", required: true, options: [] },
    );
    expect(validateFormAnswers(def, { f1: "", f2: "12" })).toEqual({ f1: "required" });
  });

  it("treats whitespace as empty", () => {
    const def = form({ id: "f1", variableId: "v1", type: "scanner", required: true, options: [] });
    expect(validateFormAnswers(def, { f1: "   " })).toEqual({ f1: "required" });
  });

  it("requires a checkbox to be checked", () => {
    const def = form({ id: "f1", variableId: "v1", type: "checkbox", required: true, options: [] });
    expect(validateFormAnswers(def, { f1: "" })).toEqual({ f1: "required" });
    expect(validateFormAnswers(def, { f1: "1" })).toEqual({});
  });

  it("passes optional fields and valid required forms", () => {
    const def = form(
      { id: "f1", variableId: "v1", type: "text", required: false, options: [] },
      { id: "f2", variableId: "v2", type: "select", required: true, options: ["a"] },
    );
    expect(validateFormAnswers(def, { f1: "", f2: "a" })).toEqual({});
  });
});

describe("applyFormAnswers", () => {
  it("overrides the targeted variables' defaults without mutating inputs", () => {
    const vars = [variable("v1", "old"), variable("v2", "keep")];
    const def = form({ id: "f1", variableId: "v1", type: "text", required: false, options: [] });
    const next = applyFormAnswers(vars, def, { f1: "new" });
    expect(next[0]?.defaultValue).toBe("new");
    expect(next[1]?.defaultValue).toBe("keep");
    expect(vars[0]?.defaultValue).toBe("old");
    expect(next[0]).not.toBe(vars[0]);
    expect(next[1]).toBe(vars[1]);
  });

  it("ignores answers for fields absent from the form", () => {
    const vars = [variable("v1", "old")];
    const def: PrintFormDefinition = { fields: [] };
    expect(applyFormAnswers(vars, def, { f9: "x" })[0]?.defaultValue).toBe("old");
  });
});

describe("sanitisePrintForm", () => {
  it("drops fields whose variable is gone", () => {
    const def = form(
      { id: "f1", variableId: "v1", type: "text", required: false, options: [] },
      { id: "f2", variableId: "gone", type: "text", required: false, options: [] },
    );
    expect(sanitisePrintForm(def, [variable("v1")])).toEqual(
      form({ id: "f1", variableId: "v1", type: "text", required: false, options: [] }),
    );
  });

  it("returns null when every field is stale, and null passes through", () => {
    const def = form({ id: "f1", variableId: "gone", type: "text", required: false, options: [] });
    expect(sanitisePrintForm(def, [variable("v1")])).toBeNull();
    expect(sanitisePrintForm(null, [variable("v1")])).toBeNull();
  });
});

describe("availableVariablesForForm", () => {
  it("lists variables not yet used by the form", () => {
    const vars = [variable("v1"), variable("v2")];
    const def = form({ id: "f1", variableId: "v1", type: "text", required: false, options: [] });
    expect(availableVariablesForForm(vars, def).map((v) => v.id)).toEqual(["v2"]);
    expect(availableVariablesForForm(vars, null).map((v) => v.id)).toEqual(["v1", "v2"]);
  });
});
