import { z } from "zod";

/** Condition operators available to a conditional transform block. */
export const TRANSFORM_CONDITION_OPS = [
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "startsWith",
  "endsWith",
  "matches",
  "gt",
  "gte",
  "lt",
  "lte",
  "empty",
  "notEmpty",
] as const;
export type TransformConditionOp = (typeof TRANSFORM_CONDITION_OPS)[number];

export const TRANSFORM_RADIXES = [2, 8, 10, 16] as const;
export type TransformRadix = (typeof TRANSFORM_RADIXES)[number];

export const MASK_TARGETS = ["newline", "tab", "control", "invisible"] as const;
export type TransformMaskTarget = (typeof MASK_TARGETS)[number];

const simpleTransformStepSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("trim") }),
  z.object({
    type: z.literal("upper"),
    /** all = UPPERCASE; capitalize = only the first letter; title = each word. */
    mode: z.enum(["all", "capitalize", "title"]).optional(),
  }),
  z.object({ type: z.literal("lower") }),
  z.object({
    type: z.literal("replace"),
    find: z.string(),
    replace: z.string(),
    /** Replace every occurrence (default) or only the first. */
    all: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("regex"),
    pattern: z.string().max(500),
    replace: z.string().max(500),
    /** JavaScript regex flags without g (all controls global). */
    flags: z.string().regex(/^[imsu]*$/).optional(),
    all: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("mask"),
    target: z.enum(MASK_TARGETS),
    replacement: z.string().max(32),
  }),
  z.object({
    type: z.literal("pad"),
    length: z.number().int().min(1),
    fill: z.string(),
    side: z.enum(["left", "right"]).optional(),
  }),
  z.object({
    type: z.literal("substr"),
    start: z.number().int().min(0),
    length: z.number().int().min(0).optional(),
  }),
  z.object({
    type: z.literal("prefix"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("suffix"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("decimal"),
    decimals: z.number().int().min(0).max(10).optional(),
    thousands: z.boolean().optional(),
    trimZeros: z.boolean().optional(),
    round: z.enum(["half-up", "half-even", "floor", "ceil"]).optional(),
  }),
  z.object({
    type: z.literal("percent"),
    decimals: z.number().int().min(0).max(10).optional(),
    /** true (default): input is a ratio (0.25 → 25%); false appends % as-is. */
    asRatio: z.boolean().optional(),
    trimZeros: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("radix"),
    from: z.enum(["2", "8", "10", "16"]).optional(),
    to: z.enum(["2", "8", "10", "16"]),
    uppercase: z.boolean().optional(),
    pad: z.number().int().min(0).max(128).optional(),
  }),
  z.object({
    type: z.literal("customBase"),
    fromBase: z.number().int().min(2).max(36).optional(),
    alphabet: z.string().min(2).max(64),
  }),
  z.object({
    type: z.literal("lookup"),
    pairs: z.array(z.object({ from: z.string(), to: z.string() })).max(1000),
    caseInsensitive: z.boolean().optional(),
    fallback: z.enum(["original", "empty", "default"]).optional(),
    fallbackValue: z.string().optional(),
  }),
  z.object({
    type: z.literal("pinyin"),
    mode: z.enum(["initials", "full"]).optional(),
    separator: z.string().max(8).optional(),
    uppercase: z.boolean().optional(),
    keepOther: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("script"),
    code: z.string().max(20_000),
  }),
]);

export type SimpleTransformStep = z.infer<typeof simpleTransformStepSchema>;

/** Recursive conditional block: applies `then` when the current value matches. */
export interface ConditionalTransformStep {
  type: "conditional";
  op: TransformConditionOp;
  compare?: string;
  then: TransformStep[];
}

export type TransformStep = SimpleTransformStep | ConditionalTransformStep;

/** One ordered step of a variable's data-transformation pipeline. The printed
 *  value passes through the steps from first to last after binding/formula. */
const conditionalTransformStepSchema: z.ZodType<ConditionalTransformStep> = z.lazy(() =>
  z.object({
    type: z.literal("conditional"),
    op: z.enum(TRANSFORM_CONDITION_OPS),
    compare: z.string().max(500).optional(),
    then: z.array(transformStepSchema).max(50),
  }),
);

export const transformStepSchema: z.ZodType<TransformStep> = z.lazy(() =>
  z.union([simpleTransformStepSchema, conditionalTransformStepSchema]),
);

/** Stable list of step types for pickers and tests. */
export const TRANSFORM_STEP_TYPES = [
  "trim",
  "upper",
  "lower",
  "replace",
  "regex",
  "mask",
  "pad",
  "substr",
  "prefix",
  "suffix",
  "decimal",
  "percent",
  "radix",
  "customBase",
  "lookup",
  "pinyin",
  "conditional",
  "script",
] as const;
export type TransformStepType = (typeof TRANSFORM_STEP_TYPES)[number];

/** Factory with sensible defaults for a newly-added step. */
export function createTransformStep(type: TransformStepType): TransformStep {
  switch (type) {
    case "replace":
      return { type, find: "", replace: "" };
    case "regex":
      return { type, pattern: "", replace: "$1" };
    case "mask":
      return { type, target: "control", replacement: " " };
    case "pad":
      return { type, length: 1, fill: "0", side: "left" };
    case "substr":
      return { type, start: 0 };
    case "prefix":
    case "suffix":
      return { type, text: "" };
    case "decimal":
      return { type, decimals: 2, thousands: false, trimZeros: false };
    case "percent":
      return { type, decimals: 1, asRatio: true };
    case "radix":
      return { type, from: "10", to: "16", uppercase: true };
    case "customBase":
      return { type, fromBase: 10, alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ" };
    case "lookup":
      return { type, pairs: [{ from: "", to: "" }], fallback: "original" };
    case "pinyin":
      return { type, mode: "initials", separator: "", uppercase: true, keepOther: true };
    case "conditional":
      return { type, op: "contains", compare: "", then: [] };
    case "script":
      return { type, code: "return value;" };
    case "trim":
    case "upper":
    case "lower":
      return { type };
  }
}

export function isConditionalStep(step: TransformStep): step is ConditionalTransformStep {
  return step.type === "conditional";
}