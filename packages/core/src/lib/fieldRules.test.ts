import { describe, expect, it } from "vitest";
import { maskToRegExpSource, validateFieldValue, worstRuleSeverity } from "./fieldRules";
import type { FieldRule } from "../types/FieldRule";

describe("fieldRules", () => {
  it("checks length using Unicode code points", () => {
    expect(validateFieldValue("AB", [{ type: "length", min: 2, max: 3 }])).toEqual([]);
    expect(validateFieldValue("A", [{ type: "length", min: 2 }])).toHaveLength(1);
    expect(validateFieldValue("ABCD", [{ type: "length", max: 3 }])[0]?.message).toContain("当前 4 位");
    // An emoji counts as one character, not two UTF-16 units.
    expect(validateFieldValue("😀", [{ type: "length", min: 1, max: 1 }])).toEqual([]);
  });

  it("checks numeric ranges and rejects non-numbers", () => {
    expect(validateFieldValue("15", [{ type: "range", min: 1, max: 99 }])).toEqual([]);
    expect(validateFieldValue("0", [{ type: "range", min: 1, max: 99 }])).toHaveLength(1);
    expect(validateFieldValue("abc", [{ type: "range", min: 0, max: 9 }])[0]?.message).toContain("不是有效数字");
    expect(validateFieldValue("", [{ type: "range", min: 0, max: 9 }])[0]?.message).toBe("必须是数字");
  });

  it("checks regex and surfaces invalid patterns as warnings", () => {
    expect(validateFieldValue("LOT-2026-01", [{ type: "regex", pattern: "^LOT-\\d{4}-\\d{2}$" }])).toEqual([]);
    expect(validateFieldValue("LOT-26", [{ type: "regex", pattern: "^LOT-\\d{4}$" }])).toHaveLength(1);
    const broken = validateFieldValue("x", [{ type: "regex", pattern: "(" }]);
    expect(broken[0]?.severity).toBe("warning");
    expect(broken[0]?.message).toContain("正则无效");
  });

  it("supports masks for digits, letters and wildcards", () => {
    expect(maskToRegExpSource("##-AA")).toBe("^\\d\\d-[A-Z][A-Z]$");
    expect(validateFieldValue("12-AB", [{ type: "mask", mask: "##-AA" }])).toEqual([]);
    expect(validateFieldValue("1a-AB", [{ type: "mask", mask: "##-AA" }])).toHaveLength(1);
    expect(validateFieldValue("A 1", [{ type: "mask", mask: "A-*" }])).toHaveLength(1);
    expect(validateFieldValue("AB", [{ type: "mask", mask: "A*" }])).toEqual([]);
    expect(validateFieldValue("x", [{ type: "mask", mask: "" }])[0]?.severity).toBe("warning");
  });

  it("honours custom messages and severity; worst severity wins", () => {
    const rules: FieldRule[] = [
      { type: "length", min: 3, severity: "warning", message: "太短了" },
      { type: "regex", pattern: "^[A-Z]+$", severity: "error" },
    ];
    const violations = validateFieldValue("ab", rules);
    expect(violations.map((v) => v.message)).toEqual(["太短了", "格式不匹配 /^[A-Z]+$/"] );
    expect(worstRuleSeverity(violations)).toBe("error");
    expect(worstRuleSeverity(violations.filter((v) => v.severity === "warning"))).toBe("warning");
    expect(worstRuleSeverity([])).toBeNull();
  });
});