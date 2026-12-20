import { describe, expect, it } from "vitest";
import { evaluateRuleExpression, ruleExpressionNames } from "./ruleExpression";

const lookup = (values: Record<string, string>) => (name: string) => values[name];

describe("evaluateRuleExpression", () => {
  it("combines comparisons and boolean operators", () => {
    const vars = { 客户: "VIP-01", qty: "12", 批号: "A1" };
    expect(evaluateRuleExpression('notEmpty(批号) && qty >= 10', lookup(vars))).toEqual({ ok: true, value: true });
    expect(evaluateRuleExpression('qty < 10 || matches(客户, "^VIP")', lookup(vars))).toEqual({ ok: true, value: true });
    expect(evaluateRuleExpression('!(qty == 12) && notEmpty(批号)', lookup(vars))).toEqual({ ok: true, value: false });
  });

  it("supports string and regex helpers", () => {
    const vars = { sku: "LW-001", note: "Fragile" };
    expect(evaluateRuleExpression('startsWith(sku, "LW-") && contains(note, "rag")', lookup(vars))).toEqual({ ok: true, value: true });
    expect(evaluateRuleExpression('len(sku) == 6 && endsWith(lower(note), "e")', lookup(vars))).toEqual({ ok: true, value: true });
    expect(evaluateRuleExpression('matches(sku, "\\\\d{3}$")', lookup(vars))).toEqual({ ok: true, value: true });
  });

  it("reports unknown variables, bad syntax and non-boolean results", () => {
    expect(evaluateRuleExpression("missing == 1", lookup({}))).toMatchObject({ ok: false, error: /未知变量/ });
    expect(evaluateRuleExpression("qty >=", lookup({ qty: "1" }))).toMatchObject({ ok: false });
    expect(evaluateRuleExpression("qty", lookup({ qty: "1" }))).toMatchObject({ ok: false, error: /布尔值/ });
    expect(evaluateRuleExpression('matches(sku, "[")', lookup({ sku: "x" }))).toMatchObject({ ok: false, error: /正则/ });
    expect(evaluateRuleExpression("a && b", lookup({ a: "1", b: "2" }))).toMatchObject({ ok: false, error: /布尔/ });
  });

  it("extracts referenced variable names in order", () => {
    expect(ruleExpressionNames('notEmpty(批号) && matches(客户, "^VIP") || qty > 2')).toEqual(["批号", "客户", "qty"]);
    expect(ruleExpressionNames("bad (")).toEqual([]);
  });
});