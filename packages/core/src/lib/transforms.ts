import type { TransformStep } from "../types/Transform";

export interface TransformStepPreview {
  stepIndex: number;
  step: TransformStep;
  before: string;
  after: string;
  changed: boolean;
}

function applyPad(value: string, step: Extract<TransformStep, { type: "pad" }>): string {
  const chars = [...value];
  if (chars.length >= step.length) return value;
  const fillChars = [...step.fill];
  if (fillChars.length === 0) return value;
  const need = step.length - chars.length;
  const pad = Array.from({ length: need }, (_, i) => fillChars[i % fillChars.length] ?? "").join("");
  return step.side === "right" ? `${value}${pad}` : `${pad}${value}`;
}

/** Applies one transformation step to a string. Unknown runtime values from an
 *  edited design file pass through untouched instead of throwing. */
export function applyTransformStep(value: string, step: TransformStep): string {
  switch (step.type) {
    case "trim":
      return value.trim();
    case "upper":
      return value.toUpperCase();
    case "lower":
      return value.toLowerCase();
    case "replace":
      return step.find === "" ? value : value.replaceAll(step.find, step.replace);
    case "pad":
      return applyPad(value, step);
    case "substr":
      return [...value].slice(step.start, step.length === undefined ? undefined : step.start + step.length).join("");
    case "prefix":
      return `${step.text}${value}`;
    case "suffix":
      return `${value}${step.text}`;
    default:
      return value;
  }
}

/** Ordered pipeline applied after binding/formula. */
export function applyTransforms(value: string, steps: readonly TransformStep[] | undefined): string {
  if (!steps || steps.length === 0) return value;
  let next = value;
  for (const step of steps) next = applyTransformStep(next, step);
  return next;
}

/** Intermediate result after every step, for a live pipeline preview. */
export function previewTransformPipeline(value: string, steps: readonly TransformStep[]): TransformStepPreview[] {
  const out: TransformStepPreview[] = [];
  let current = value;
  for (const [stepIndex, step] of steps.entries()) {
    const next = applyTransformStep(current, step);
    out.push({ stepIndex, step, before: current, after: next, changed: next !== current });
    current = next;
  }
  return out;
}