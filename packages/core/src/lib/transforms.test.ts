import { describe, expect, it } from "vitest";
import { applyTransforms, previewTransformPipeline } from "./transforms";
import { compositeToFormula, renderComposite, type CompositeSegment } from "./compositeTemplate";
import { evaluateFormula } from "./formula";
import type { TransformStep } from "../types/Transform";

describe("transform pipeline", () => {
  it("applies steps strictly in order", () => {
    const steps: TransformStep[] = [
      { type: "trim" },
      { type: "upper" },
      { type: "replace", find: "-", replace: "/" },
      { type: "pad", length: 9, fill: "0", side: "left" },
    ];
    expect(applyTransforms("  ab-c  ", steps)).toBe("00000AB/C");
    expect(applyTransforms(" ab-c ", steps)).not.toBe(applyTransforms(" ab-c ", [...steps].reverse()));
  });

  it("supports upper/lower/trim/replace/pad/substr/prefix/suffix", () => {
    expect(applyTransforms(" aB ", [{ type: "trim" }, { type: "lower" }])).toBe("ab");
    expect(applyTransforms("abab", [{ type: "replace", find: "a", replace: "x" }])).toBe("xbxb");
    expect(applyTransforms("7", [{ type: "pad", length: 4, fill: "0" }])).toBe("0007");
    expect(applyTransforms("7", [{ type: "pad", length: 4, fill: "0", side: "right" }])).toBe("7000");
    expect(applyTransforms("ABCDE", [{ type: "substr", start: 1, length: 3 }])).toBe("BCD");
    expect(applyTransforms("X", [{ type: "prefix", text: "P-" }, { type: "suffix", text: "-S" }])).toBe("P-X-S");
  });

  it("reports every intermediate value for live preview", () => {
    const preview = previewTransformPipeline(" ab ", [
      { type: "trim" },
      { type: "upper" },
      { type: "prefix", text: "X" },
    ]);
    expect(preview.map((p) => p.after)).toEqual(["ab", "AB", "XAB"]);
    expect(preview.map((p) => p.before)).toEqual([" ab ", "ab", "AB"]);
    expect(preview[0]?.changed).toBe(true);
  });

  it("leaves values untouched when the pipeline is absent", () => {
    expect(applyTransforms("raw", undefined)).toBe("raw");
    expect(applyTransforms("raw", [])).toBe("raw");
  });
});

describe("composite template", () => {
  const segments: CompositeSegment[] = [
    { kind: "literal", text: "LOT-" },
    { kind: "variable", variableName: "batch", transforms: [{ type: "trim" }, { type: "upper" }] },
    { kind: "literal", text: "-" },
    { kind: "variable", variableName: "sn", transforms: [{ type: "pad", length: 4, fill: "0", side: "left" }] },
  ];

  it("renders each segment with its own transforms and ordering", () => {
    expect(renderComposite(segments, { valueOf: (name) => (name === "batch" ? " ab " : "7") })).toBe("LOT-AB-0007");
    // Reordering segments reorders output without touching transforms.
    const [s0, s1, s2, s3] = segments as [
      CompositeSegment,
      CompositeSegment,
      CompositeSegment,
      CompositeSegment,
    ];
    expect(renderComposite([s3, s2, s1, s0], {
      valueOf: (name) => (name === "batch" ? " ab " : "7"),
    })).toBe("0007-ABLOT-");
  });

  it("compiles to a formula that evaluates to the same result", () => {
    const compiled = compositeToFormula(segments);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const evaluated = evaluateFormula(compiled.formula, {
      now: new Date(2026, 0, 1),
      lookup: (name) => (name === "batch" ? " ab " : name === "sn" ? "7" : undefined),
    });
    expect(evaluated).toEqual({ ok: true, value: "LOT-AB-0007" });
  });

  it("reports variable names the formula language cannot reference", () => {
    const compiled = compositeToFormula([{ kind: "variable", variableName: "产品 编码" }]);
    expect(compiled.ok).toBe(false);
    if (!compiled.ok) expect(compiled.error).toContain("产品 编码");
  });
});
describe("case styles (#248)", () => {
  it("supports sentence case and title case without changing existing uppercase", () => {
    const run = (value: string, mode: "all" | "capitalize" | "title") =>
      applyTransforms(value, [{ type: "upper", mode }]);
    expect(run("heLLo", "all")).toBe("HELLO");
    expect(run("heLLo WORLD", "capitalize")).toBe("Hello world");
    expect(run("heLLo woRLD", "title")).toBe("Hello World");
    expect(run("o'neil industrial-label", "title")).toBe("O'neil Industrial-Label");
  });
});
