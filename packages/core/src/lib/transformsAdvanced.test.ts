import { describe, expect, it } from "vitest";
import { applyTransforms, applyTransformsResult, previewTransformPipeline, validateTransformSteps } from "./transforms";
import type { TransformStep } from "../types/Transform";

describe("advanced transform steps", () => {
  it("replaces only the first occurrence when all=false", () => {
    expect(applyTransforms("a-a-a", [{ type: "replace", find: "a", replace: "b", all: false }])).toBe("b-a-a");
    expect(applyTransforms("a-a-a", [{ type: "replace", find: "a", replace: "b" }])).toBe("b-b-b");
  });

  it("supports regex replacement with groups and flags", () => {
    const steps: TransformStep[] = [
      { type: "regex", pattern: "(\\d{4})-(\\d{2})-(\\d{2})", replace: "$2/$3/$1" },
      { type: "regex", pattern: "x", replace: "X", flags: "i" },
    ];
    expect(applyTransforms("2026-12-27 x", steps)).toBe("12/27/2026 X");
    expect(applyTransforms("aaa", [{ type: "regex", pattern: "a", replace: "b", all: false }])).toBe("baa");
    const bad = previewTransformPipeline("a", [{ type: "regex", pattern: "(", replace: "" }]);
    expect(bad[0]?.error).toBeTruthy();
    expect(validateTransformSteps([{ type: "regex", pattern: "(", replace: "" }])).toContain("正则");
  });

  it("masks newlines, tabs, control and invisible characters", () => {
    expect(applyTransforms("a\r\nb\nc", [{ type: "mask", target: "newline", replacement: " | " }])).toBe("a | b | c");
    expect(applyTransforms("a\tb", [{ type: "mask", target: "tab", replacement: " " }])).toBe("a b");
    expect(applyTransforms("a\u0000b\u0007c", [{ type: "mask", target: "control", replacement: "" }])).toBe("abc");
    expect(applyTransforms("a\u200Bb\uFEFFc", [{ type: "mask", target: "invisible", replacement: "" }])).toBe("abc");
  });

  it("formats numbers, percentages, radix and custom bases", () => {
    expect(applyTransforms(" 1234.567 ", [{ type: "decimal", decimals: 2, thousands: true }])).toBe("1,234.57");
    expect(applyTransforms("1.005", [{ type: "decimal", decimals: 2, round: "half-up" }])).toBe("1.01");
    expect(applyTransforms("2.5", [{ type: "decimal", decimals: 0, round: "half-even" }])).toBe("2");
    expect(applyTransforms("3.5", [{ type: "decimal", decimals: 0, round: "half-even" }])).toBe("4");
    expect(applyTransforms("12.3", [{ type: "decimal", decimals: 2, trimZeros: true }])).toBe("12.3");
    expect(applyTransforms("0.256", [{ type: "percent", decimals: 1 }])).toBe("25.6%");
    expect(applyTransforms("25.6%", [{ type: "percent", decimals: 1, trimZeros: true }])).toBe("25.6%");
    expect(applyTransforms("25.6", [{ type: "percent", decimals: 1, asRatio: false }])).toBe("25.6%");
    expect(applyTransforms("255", [{ type: "radix", to: "16" }])).toBe("FF");
    expect(applyTransforms("-10", [{ type: "radix", to: "2", pad: 8 }])).toBe("-00001010");
    expect(applyTransforms("0xFF", [{ type: "radix", from: "16", to: "10" }])).toBe("255");
    expect(applyTransforms("35", [{ type: "customBase", alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ" }])).toBe("Z");
    expect(applyTransforms("64", [{ type: "customBase", alphabet: "0123456789ABCDEF" }])).toBe("40");
    expect(applyTransforms("1024", [{ type: "customBase", fromBase: 10, alphabet: "01" }])).toBe("10000000000");
  });

  it("looks up mappings with fallback modes", () => {
    const pairs = [{ from: "SH", to: "上海" }, { from: "SZ", to: "苏州" }];
    expect(applyTransforms("SH", [{ type: "lookup", pairs }])).toBe("上海");
    expect(applyTransforms("sh", [{ type: "lookup", pairs, caseInsensitive: true }])).toBe("上海");
    expect(applyTransforms("BJ", [{ type: "lookup", pairs }])).toBe("BJ");
    expect(applyTransforms("BJ", [{ type: "lookup", pairs, fallback: "empty" }])).toBe("");
    expect(applyTransforms("BJ", [{ type: "lookup", pairs, fallback: "default", fallbackValue: "未知" }])).toBe("未知");
  });

  it("extracts pinyin initials and full pinyin", () => {
    expect(applyTransforms("苏州越阳", [{ type: "pinyin" }])).toBe("SZYY");
    expect(applyTransforms("苏州越阳", [{ type: "pinyin", mode: "full", uppercase: false }])).toBe("suzhouyueyang");
    expect(applyTransforms("苏州-1号", [{ type: "pinyin", separator: "/" }])).toBe("S/Z/-/1/H");
    expect(applyTransforms("苏州-A", [{ type: "pinyin", keepOther: false, uppercase: false }])).toBe("sz");
    expect(applyTransforms("重庆", [{ type: "pinyin", mode: "full", uppercase: false }])).toBe("chongqing");
  });

  it("runs nested conditional pipelines only when the condition matches", () => {
    const steps: TransformStep[] = [
      {
        type: "conditional",
        op: "gt",
        compare: "100",
        then: [{ type: "decimal", decimals: 0, thousands: true }, { type: "prefix", text: "BIG-" }],
      },
      { type: "upper" },
    ];
    expect(applyTransforms("1234", steps)).toBe("BIG-1,234");
    expect(applyTransforms("12", steps)).toBe("12");
    expect(applyTransforms("", [{ type: "conditional", op: "empty", then: [{ type: "prefix", text: "-" }] }])).toBe("-");
    const regex = previewTransformPipeline("abc", [
      { type: "conditional", op: "matches", compare: "(", then: [{ type: "upper" }] },
    ]);
    expect(regex[0]?.error).toContain("条件正则无效");
  });

  it("chains sandboxed scripts as pipeline steps and surfaces errors", () => {
    const steps: TransformStep[] = [
      { type: "script", code: 'return value.replace(/\\D/g, "").slice(-4);' },
      { type: "pad", length: 6, fill: "0" },
    ];
    expect(applyTransforms("SN:12-345678", steps)).toBe("005678");
    const failed = applyTransformsResult("x", [{ type: "script", code: "nope()" }]);
    expect(failed.error).toContain("未定义的变量");
    const preview = previewTransformPipeline("x", [
      { type: "script", code: "return value.toUpperCase();" },
      { type: "script", code: "missing()" },
      { type: "prefix", text: "-" },
    ]);
    expect(preview[0]?.after).toBe("X");
    expect(preview[1]?.error).toBeTruthy();
    expect(preview[2]?.after).toBe("X");
    expect(validateTransformSteps([{ type: "script", code: "if (" }])).toContain("脚本第");
  });

  it("validates nested condition depth and keeps preview error flags", () => {
    const nested: TransformStep = { type: "conditional", op: "notEmpty", then: [] };
    let deep: TransformStep = nested;
    for (let i = 0; i < 15; i++) deep = { type: "conditional", op: "notEmpty", then: [deep] };
    expect(validateTransformSteps([deep])).toContain("嵌套层级过深");
  });
});