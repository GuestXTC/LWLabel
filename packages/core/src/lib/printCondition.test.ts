import { describe, it, expect } from "vitest";
import type { PrintCondition, PrintConditionRule } from "../types/PrintCondition";
import type { LabelObject } from "../types/Group";
import {
  applyPrintConditions,
  evaluatePrintCondition,
  pruneConditionsInTree,
  ruleHolds,
  sanitisePrintCondition,
} from "./printCondition";

const rule = (patch: Partial<PrintConditionRule>): PrintConditionRule => ({
  id: "r",
  variableId: "v1",
  op: "equals",
  value: "",
  ...patch,
});

const condition = (rules: PrintConditionRule[], match: "all" | "any" = "all"): PrintCondition => ({
  match,
  rules,
});

const leaf = (id: string, cond?: PrintCondition): LabelObject =>
  ({ id, type: "text", x: 0, y: 0, rotation: 0, props: {}, ...(cond ? { printCondition: cond } : {}) }) as LabelObject;

const group = (id: string, children: LabelObject[], cond?: PrintCondition): LabelObject =>
  ({ id, type: "group", x: 0, y: 0, rotation: 0, children, ...(cond ? { printCondition: cond } : {}) }) as LabelObject;

const valueOf = (values: Record<string, string>) => (id: string) => values[id] ?? "";

describe("ruleHolds", () => {
  it("empty / notEmpty trim whitespace", () => {
    expect(ruleHolds(rule({ op: "empty" }), "  ")).toBe(true);
    expect(ruleHolds(rule({ op: "empty" }), "x")).toBe(false);
    expect(ruleHolds(rule({ op: "notEmpty" }), "x")).toBe(true);
  });

  it("equals / notEquals compare exact strings", () => {
    expect(ruleHolds(rule({ op: "equals", value: "A" }), "A")).toBe(true);
    expect(ruleHolds(rule({ op: "notEquals", value: "A" }), "B")).toBe(true);
  });

  it("contains / notContains match substrings", () => {
    expect(ruleHolds(rule({ op: "contains", value: "bc" }), "abcd")).toBe(true);
    expect(ruleHolds(rule({ op: "notContains", value: "z" }), "abcd")).toBe(true);
  });

  it("numeric ordering compares numbers, not strings", () => {
    expect(ruleHolds(rule({ op: "gt", value: "9" }), "10")).toBe(true);
    expect(ruleHolds(rule({ op: "lt", value: "20" }), "10")).toBe(true);
    expect(ruleHolds(rule({ op: "gte", value: "10" }), "10")).toBe(true);
    expect(ruleHolds(rule({ op: "lte", value: "10" }), "10")).toBe(true);
  });

  it("falls back to locale ordering for non-numeric values", () => {
    expect(ruleHolds(rule({ op: "gt", value: "b" }), "c")).toBe(true);
  });
});

describe("evaluatePrintCondition", () => {
  it("all requires every rule to hold", () => {
    const cond = condition([
      rule({ id: "a", variableId: "v1", op: "equals", value: "A" }),
      rule({ id: "b", variableId: "v2", op: "notEmpty" }),
    ]);
    expect(evaluatePrintCondition(cond, valueOf({ v1: "A", v2: "x" }))).toBe(true);
    expect(evaluatePrintCondition(cond, valueOf({ v1: "A", v2: "" }))).toBe(false);
  });

  it("any needs just one rule to hold", () => {
    const cond = condition(
      [rule({ id: "a", value: "A" }), rule({ id: "b", variableId: "v2", op: "equals", value: "B" })],
      "any",
    );
    expect(evaluatePrintCondition(cond, valueOf({ v1: "A", v2: "" }))).toBe(true);
    expect(evaluatePrintCondition(cond, valueOf({ v1: "x", v2: "x" }))).toBe(false);
  });

  it("uses an expression script instead of builder rules and fails closed", () => {
    const cond: PrintCondition = {
      match: "all",
      rules: [],
      expression: 'notEmpty(批号) && qty >= 10',
    };
    const lookup = (values: Record<string, string>) => (name: string) => values[name];
    expect(evaluatePrintCondition(cond, () => "", lookup({ 批号: "A1", qty: "12" }))).toBe(true);
    expect(evaluatePrintCondition(cond, () => "", lookup({ 批号: "", qty: "12" }))).toBe(false);
    expect(evaluatePrintCondition({ ...cond, expression: "missing == 1" }, () => "", lookup({}))).toBe(false);
    expect(evaluatePrintCondition({ ...cond, expression: "  " }, () => "", lookup({}))).toBe(false);
  });
});

describe("sanitisePrintCondition", () => {
  it("drops rules referencing missing variables and returns undefined when empty", () => {
    const cond = condition([
      rule({ id: "a", variableId: "v1" }),
      rule({ id: "b", variableId: "gone" }),
    ]);
    const next = sanitisePrintCondition(cond, new Set(["v1"]));
    expect(next?.rules).toHaveLength(1);
    expect(sanitisePrintCondition(cond, new Set(["other"]))).toBeUndefined();
  });

  it("keeps an expression-only condition even when builder rules are gone", () => {
    const cond: PrintCondition = { match: "all", rules: [], expression: "notEmpty(批号)" };
    expect(sanitisePrintCondition(cond, new Set())).toEqual(cond);
    expect(sanitisePrintCondition({ ...cond, expression: " " }, new Set())).toBeUndefined();
  });
});

describe("applyPrintConditions", () => {
  it("keeps unconditional objects and removes failing leaves", () => {
    const objects = [
      leaf("a"),
      leaf("b", condition([rule({ op: "equals", value: "A" })])),
    ];
    expect(applyPrintConditions(objects, valueOf({ v1: "A" })).map((o) => o.id)).toEqual(["a", "b"]);
    expect(applyPrintConditions(objects, valueOf({ v1: "X" })).map((o) => o.id)).toEqual(["a"]);
  });

  it("prunes groups that lose all children and rebuilds partial groups", () => {
    const objects = [
      group("g", [
        leaf("c1", condition([rule({ id: "r1", variableId: "v1", op: "notEmpty" })])),
        leaf("c2", condition([rule({ id: "r2", variableId: "v2", op: "notEmpty" })])),
      ]),
    ];
    const empty = applyPrintConditions(objects, valueOf({ v1: "", v2: "" }));
    expect(empty).toHaveLength(0);
    const partial = applyPrintConditions(objects, valueOf({ v1: "x", v2: "" }));
    expect(partial).toHaveLength(1);
    expect((partial[0] as { children: LabelObject[] }).children).toHaveLength(1);
  });

  it("removes a group whose own condition fails", () => {
    const objects = [group("g", [leaf("c")], condition([rule({ op: "equals", value: "A" })]))];
    expect(applyPrintConditions(objects, valueOf({ v1: "X" }))).toHaveLength(0);
  });
});

describe("pruneConditionsInTree", () => {
  it("clears conditions after variable removal and keeps identity when unchanged", () => {
    const objects = [
      leaf("a", condition([rule({ variableId: "v1" })])),
      group("g", [leaf("c", condition([rule({ variableId: "gone" })]))]),
    ];
    const next = pruneConditionsInTree(objects, new Set(["v1"]));
    expect(next[0]).toBe(objects[0]);
    const prunedGroup = next[1] as { children: LabelObject[] };
    expect(prunedGroup.children[0]).not.toHaveProperty("printCondition");
  });
});
