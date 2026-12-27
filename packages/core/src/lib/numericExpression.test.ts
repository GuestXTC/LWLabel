import { describe, expect, it } from "vitest";
import { isPlainNumberText, parseNumericExpression } from "./numericExpression";

describe("parseNumericExpression", () => {
  it("parses plain numbers", () => {
    expect(parseNumericExpression("12.5")).toBe(12.5);
    expect(parseNumericExpression("-3")).toBe(-3);
    expect(parseNumericExpression(".5")).toBe(0.5);
  });

  it("evaluates arithmetic expressions with precedence and parentheses", () => {
    expect(parseNumericExpression("25.4/2")).toBeCloseTo(12.7);
    expect(parseNumericExpression("(100-10)/3")).toBeCloseTo(30);
    expect(parseNumericExpression("2*3+4")).toBe(10);
    expect(parseNumericExpression("2*(3+4)")).toBe(14);
    expect(parseNumericExpression("10×2÷4")).toBe(5);
    expect(parseNumericExpression("-2 * -3")).toBe(6);
  });

  it("rejects incomplete or invalid input", () => {
    expect(parseNumericExpression("")).toBeNull();
    expect(parseNumericExpression("25.4/")).toBeNull();
    expect(parseNumericExpression("1/0")).toBeNull();
    expect(parseNumericExpression("1.2.3")).toBeNull();
    expect(parseNumericExpression("alert(1)")).toBeNull();
    expect(parseNumericExpression("(1+2")).toBeNull();
  });

  it("detects plain number text for live commits", () => {
    expect(isPlainNumberText("12.5")).toBe(true);
    expect(isPlainNumberText("  -3 ")).toBe(true);
    expect(isPlainNumberText("25.4/2")).toBe(false);
    expect(isPlainNumberText(".")).toBe(false);
  });
});