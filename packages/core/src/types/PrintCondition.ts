/**
 * Conditional-print model.
 *
 * A print condition is a designer-built predicate attached to an object:
 * at print time its rules are evaluated against the effective variable
 * values (defaults, print-form answers or dataset rows), and the object is
 * omitted whenever the predicate comes back false. Pure data, no view or
 * print-engine imports, so it round-trips through the design file and the
 * store without coupling.
 */
import { z } from "zod";

/** Predicates a rule can use. Empty/not-empty ignore `value`; the
 *  comparison operators compare either numbers or strings. */
export const PRINT_CONDITION_OPS = [
  "empty",
  "notEmpty",
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "gt",
  "gte",
  "lt",
  "lte",
] as const;

export type PrintConditionOp = (typeof PRINT_CONDITION_OPS)[number];

export const printConditionRuleSchema = z.object({
  id: z.string(),
  /** Id of the variable whose value this rule reads. */
  variableId: z.string(),
  op: z.enum(PRINT_CONDITION_OPS),
  /** Literal right-hand side for comparison ops; empty/not-empty ignore it. */
  value: z.string().default(""),
});

export type PrintConditionRule = z.infer<typeof printConditionRuleSchema>;

/** How several rules combine: every rule (AND) or any rule (OR). */
export const printConditionSchema = z.object({
  match: z.enum(["all", "any"]).default("all"),
  rules: z.array(printConditionRuleSchema).default([]),
  /**
   * Optional custom rule script. When present (even blank while editing) it
   * replaces the builder rules and must evaluate to a boolean against the
   * variable names, e.g. `notEmpty(批号) && qty >= 10`.
   */
  expression: z.string().optional(),
});

export type PrintCondition = z.infer<typeof printConditionSchema>;
