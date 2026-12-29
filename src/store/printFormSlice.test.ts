import { describe, it, expect, beforeEach } from "vitest";
import { useLabelStore } from "./labelStore";
import type { Variable } from "@lwlabel/core/types/Variable";

const variables: Variable[] = [
  { id: "v1", name: "v1", fnNumber: 1, defaultValue: "AAA" },
  { id: "v2", name: "v2", fnNumber: 2, defaultValue: "" },
];

beforeEach(() => {
  useLabelStore.setState({
    variables,
    printForm: null,
    runtimeAnswers: null,
  });
});

describe("print form designer actions", () => {
  it("adds, updates, reorders and removes fields", () => {
    const store = useLabelStore.getState();
    const f1 = store.addFormField("v1");
    const f2 = useLabelStore.getState().addFormField("v2");
    expect(f1).not.toBeNull();
    expect(f2).not.toBeNull();
    const state = useLabelStore.getState();
    expect(state.printForm?.fields).toHaveLength(2);

    useLabelStore.getState().updateFormField(f1!, { required: true, type: "select", options: ["a", "b"] });
    expect(useLabelStore.getState().printForm?.fields[0]).toMatchObject({
      required: true,
      type: "select",
      options: ["a", "b"],
    });

    // Reorder: f1 moves down past f2.
    useLabelStore.getState().moveFormField(f1!, "down");
    expect(useLabelStore.getState().printForm?.fields.map((f) => f.id)).toEqual([f2, f1]);
    // Moving the now-last field further down is a no-op.
    useLabelStore.getState().moveFormField(f1!, "down");
    expect(useLabelStore.getState().printForm?.fields.map((f) => f.id)).toEqual([f2, f1]);

    useLabelStore.getState().removeFormField(f2!);
    useLabelStore.getState().removeFormField(f1!);
    expect(useLabelStore.getState().printForm).toBeNull();
  });

  it("refuses a duplicate variable and an unknown variable", () => {
    useLabelStore.getState().addFormField("v1");
    expect(useLabelStore.getState().addFormField("v1")).toBeNull();
    expect(useLabelStore.getState().addFormField("nope")).toBeNull();
  });

  it("stores and clears runtime answers", () => {
    const f1 = useLabelStore.getState().addFormField("v1");
    useLabelStore.getState().setRuntimeAnswers({ [f1!]: "BBB" });
    expect(useLabelStore.getState().runtimeAnswers).toEqual({ [f1!]: "BBB" });
    useLabelStore.getState().setRuntimeAnswers(null);
    expect(useLabelStore.getState().runtimeAnswers).toBeNull();
  });

  it("adds each built-in print control once", () => {
    const id = useLabelStore.getState().addBuiltinFormField("quantity");
    expect(id).not.toBeNull();
    expect(useLabelStore.getState().addBuiltinFormField("quantity")).toBeNull();
    expect(useLabelStore.getState().addBuiltinFormField("startSerial")).not.toBeNull();
    expect(useLabelStore.getState().addBuiltinFormField("printer")).not.toBeNull();
    expect(useLabelStore.getState().printForm?.fields.map((f) => f.type)).toEqual([
      "quantity",
      "startSerial",
      "printer",
    ]);
  });

  it("clears runtime start serial independently", () => {
    useLabelStore.getState().setRuntimeStartSerial(120);
    expect(useLabelStore.getState().runtimeStartSerial).toBe(120);
    useLabelStore.getState().setRuntimeStartSerial(null);
    expect(useLabelStore.getState().runtimeStartSerial).toBeNull();
  });
});
