import type { TransformStep } from "../types/Transform";
import { applyTransforms } from "./transforms";

/** One ordered piece of a composite text/barcode value. */
export type CompositeSegment =
  | { kind: "literal"; text: string }
  | { kind: "variable"; variableName: string; transforms?: readonly TransformStep[] };

export interface CompositeRenderOptions {
  /** Resolve a variable's base value (before segment transforms). */
  valueOf: (variableName: string) => string | undefined;
}

/** Renders a composite directly: literal pieces stay verbatim, each variable
 *  piece can carry its own transform pipeline. */
export function renderComposite(
  segments: readonly CompositeSegment[],
  options: CompositeRenderOptions,
): string {
  let out = "";
  for (const segment of segments) {
    if (segment.kind === "literal") {
      out += segment.text;
      continue;
    }
    const raw = options.valueOf(segment.variableName) ?? "";
    out += applyTransforms(raw, segment.transforms);
  }
  return out;
}

const formulaString = (value: string): string =>
  `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"`;

const VARIABLE_IDENTIFIER_RE = /^[\p{L}_][\p{L}\p{N}_]*$/u;

/** Compiles one segment's transform pipeline into nested formula calls.
 *  Returns null when a step cannot be expressed by the formula language. */
function transformFormula(expr: string, step: TransformStep): string | null {
  switch (step.type) {
    case "trim":
      return `trim(${expr})`;
    case "upper":
      return `upper(${expr})`;
    case "lower":
      return `lower(${expr})`;
    case "replace":
      return `replace(${expr}, ${formulaString(step.find)}, ${formulaString(step.replace)})`;
    case "pad":
      return `pad(${expr}, ${step.length}, ${formulaString(step.fill)}, ${formulaString(step.side ?? "left")})`;
    case "substr":
      // Transform substr is 0-based; the formula language's substr is 1-based.
      return step.length === undefined
        ? `substr(${expr}, ${step.start + 1})`
        : `substr(${expr}, ${step.start + 1}, ${step.length})`;
    case "prefix":
      return `concat(${formulaString(step.text)}, ${expr})`;
    case "suffix":
      return `concat(${expr}, ${formulaString(step.text)})`;
    default:
      return null;
  }
}

/** Compiles an ordered segment list into an `expr` variable formula, so the
 *  operator can reorder/replace pieces without losing per-piece transforms.
 *  A formula cannot reference names with spaces/punctuation; those return a
 *  readable error instead of silently dropping the piece. */
export function compositeToFormula(
  segments: readonly CompositeSegment[],
): { ok: true; formula: string } | { ok: false; error: string } {
  const parts: string[] = [];
  for (const [index, segment] of segments.entries()) {
    if (segment.kind === "literal") {
      if (segment.text !== "") parts.push(formulaString(segment.text));
      continue;
    }
    if (!VARIABLE_IDENTIFIER_RE.test(segment.variableName)) {
      return {
        ok: false,
        error: `第 ${index + 1} 段变量名「${segment.variableName}」含有公式不支持的字符（空格、标点等）`,
      };
    }
    let expr = segment.variableName;
    for (const step of segment.transforms ?? []) {
      const next = transformFormula(expr, step);
      if (next === null) {
        return { ok: false, error: `第 ${index + 1} 段包含公式不支持的变换步骤（${step.type}），请改用变换流水线或脚本` };
      }
      expr = next;
    }
    parts.push(expr);
  }
  if (parts.length === 0) return { ok: false, error: "组合模板至少需要一段内容" };
  return { ok: true, formula: parts.length === 1 ? parts[0] ?? "" : `concat(${parts.join(", ")})` };
}