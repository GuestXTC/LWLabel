import { describe, expect, it } from "vitest";
import { checkFormula, evaluateFormula, formatDate, formulaRefs } from "./formula";

const now = new Date(2026, 0, 5, 9, 7, 3);
const ctx = {
  now,
  lookup: (name: string): string | undefined =>
    ({ SKU: "AB-12", Batch: "0007", Qty: "12" })[name],
};

const value = (src: string): string => {
  const result = evaluateFormula(src, ctx);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

describe("evaluateFormula", () => {
  it("concatenates text and fields with +", () => {
    expect(value('SKU + "-" + Batch')).toBe("AB-12-0007");
    expect(value('concat(SKU, "/", Batch)')).toBe("AB-12/0007");
  });

  it("formats dates and times from now", () => {
    expect(value('date("yyyyMMdd")')).toBe("20260105");
    expect(value('date("yyyy-MM-dd")')).toBe("2026-01-05");
    expect(value('time("HH:mm")')).toBe("09:07");
    expect(formatDate(now, "yy/M/d H:m:s")).toBe("26/1/5 9:7:3");
  });

  it("covers text helpers", () => {
    expect(value("upper(SKU)")).toBe("AB-12");
    expect(value("lower(SKU)")).toBe("ab-12");
    expect(value("len(SKU)")).toBe("5");
    expect(value('substr(Batch, 3, 2)')).toBe("07");
    expect(value("left(Batch, 2)")).toBe("00");
    expect(value("right(Batch, 2)")).toBe("07");
    expect(value('pad(Qty, 4, "0")')).toBe("0012");
    expect(value('pad(Qty, 4, "0", "right")')).toBe("1200");
    expect(value('replace(SKU, "-", "")')).toBe("AB12");
    expect(value('trim("  x  ")')).toBe("x");
    expect(value('round("3.14159", 2)')).toBe("3.14");
  });

  it("branches with if and truthiness", () => {
    expect(value('if(Qty, "有", "无")')).toBe("有");
    expect(value('if("0", "有", "无")')).toBe("无");
    expect(value('if("", "有", "无")')).toBe("无");
  });

  it("keeps literal quotes and escapes", () => {
    expect(value('"a\\"b"')).toBe('a"b');
    expect(value("'x' + 1")).toBe("x1");
  });

  it("reports user-facing errors instead of throwing", () => {
    const unknownFn = evaluateFormula("nope(1)", ctx);
    expect(unknownFn.ok).toBe(false);
    expect(!unknownFn.ok && unknownFn.error).toContain("未知函数");
    const unknownField = evaluateFormula("Missing", ctx);
    expect(unknownField.ok).toBe(false);
    expect(!unknownField.ok && unknownField.error).toContain("未知字段");
    expect(evaluateFormula("concat(", ctx).ok).toBe(false);
    expect(evaluateFormula("", ctx).ok).toBe(false);
    expect(evaluateFormula('"x" "y"', ctx).ok).toBe(false);
  });

  it("accepts a leading = and reports refs", () => {
    expect(value("=upper(SKU)")).toBe("AB-12");
    expect(formulaRefs('concat(SKU, "-", Batch)')).toEqual(["SKU", "Batch"]);
    expect(formulaRefs("concat(")).toEqual([]);
  });

  it("checks syntax without a context", () => {
    expect(checkFormula("concat(SKU, Batch)")).toBeNull();
    expect(checkFormula("concat(SKU")).not.toBeNull();
    expect(checkFormula("   ")).not.toBeNull();
  });

  it("runs the date engine: add, diff and the expiry workflow", () => {
    // Production date + 180 shelf-life days = expiry date.
    expect(value('dateAdd("2026-01-05", 180)')).toBe("2026-07-04");
    expect(value('dateAdd("2026-01-31", 1, "month")')).toBe("2026-02-28");
    expect(value('dateAdd("2026-01-05", -1, "year", "yyyyMMdd")')).toBe("20250105");
    expect(value('dateDiff("2026-01-05", "2026-07-04")')).toBe("180");
    expect(value('dateDiff("2026-01-05", "2026-02-05", "month")')).toBe("1");
  });

  it("parses, reformats and reads date parts", () => {
    expect(value('parseDate("20260105", "yyyyMMdd")')).toBe("2026-01-05 00:00:00");
    expect(value('formatDate("2026-01-05", "yyyy/MM/dd")')).toBe("2026/01/05");
    expect(value('dayOfYear("2026-01-05")')).toBe("5");
    // 2026-01-05 is a Monday.
    expect(value('dayOfWeek("2026-01-05")')).toBe("1");
    expect(value('weekOfYear("2026-01-05")')).toBe("2");
  });

  it("surfaces invalid date arguments as formula errors", () => {
    expect(evaluateFormula('dateAdd("nope", 1)', ctx).ok).toBe(false);
    expect(evaluateFormula('dateDiff("2026-01-05", "x")', ctx).ok).toBe(false);
  });
});

describe("date engine formatting tokens", () => {
  it("renders day-of-year, ISO week and weekday numerically", () => {
    const d = new Date(2026, 0, 5);
    expect(formatDate(d, "DDD")).toBe("005");
    expect(formatDate(d, "ww")).toBe("02");
    expect(formatDate(d, "e")).toBe("1");
  });
});
