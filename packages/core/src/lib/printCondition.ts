/**
 * Print-condition evaluation and object filtering.
 *
 * Pure functions only: the generator supplies a `valueOf` callback bound to
 * the effective variables of the print, so the same code serves single
 * labels, print-form answers and per-record dataset rows.
 */
import type { PrintCondition, PrintConditionRule } from "../types/PrintCondition";
import { isGroup, type LabelObject } from "../types/Group";
import { evaluateRuleExpression } from "./ruleExpression";

/** Numeric comparison when both sides parse as numbers, else locale-aware
 *  string ordering, mirroring how a designer reads the values. */
function compare(left: string, right: string): number {
  const a = Number(left);
  const b = Number(right);
  if (left.trim() !== "" && right.trim() !== "" && Number.isFinite(a) && Number.isFinite(b)) return a - b;
  return left.localeCompare(right);
}

/** Whether one rule holds for the variable's effective value. */
export function ruleHolds(rule: PrintConditionRule, value: string): boolean {
  const v = value ?? "";
  const target = rule.value;
  switch (rule.op) {
    case "empty":
      return v.trim() === "";
    case "notEmpty":
      return v.trim() !== "";
    case "equals":
      return v === target;
    case "notEquals":
      return v !== target;
    case "contains":
      return v.includes(target);
    case "notContains":
      return !v.includes(target);
    case "gt":
      return compare(v, target) > 0;
    case "gte":
      return compare(v, target) >= 0;
    case "lt":
      return compare(v, target) < 0;
    case "lte":
      return compare(v, target) <= 0;
  }
}

/**
 * Whether the whole condition passes for the values `valueOf` resolves.
 * When `expression` is present it replaces the builder rules; `lookupByName`
 * maps script identifiers (variable names) to their effective values and
 * defaults to treating identifiers as variable ids for older callers. A syntax
 * or runtime error fails closed (object omitted) instead of printing by accident.
 */
export function evaluatePrintCondition(
  condition: PrintCondition,
  valueOf: (variableId: string) => string,
  lookupByName?: (variableName: string) => string | undefined,
): boolean {
  if (condition.expression !== undefined) {
    const src = condition.expression.trim();
    if (src === "") return false;
    const result = evaluateRuleExpression(src, lookupByName ?? ((name) => valueOf(name)));
    return result.ok ? result.value : false;
  }
  const results = condition.rules.map((rule) => ruleHolds(rule, valueOf(rule.variableId) ?? ""));
  return condition.match === "any" ? results.some(Boolean) : results.every(Boolean);
}

/** Drop rules whose variables no longer exist; undefined once no rule
 *  remains so callers can clear the object's condition. An expression script
 *  stays as written (it is validated in the condition editor). */
export function sanitisePrintCondition(
  condition: PrintCondition,
  variableIds: ReadonlySet<string>,
): PrintCondition | undefined {
  const hasExpression = condition.expression !== undefined && condition.expression.trim() !== "";
  const rules = condition.rules.filter((rule) => variableIds.has(rule.variableId));
  if (!hasExpression && rules.length === 0) return undefined;
  return rules.length === condition.rules.length ? condition : { ...condition, rules };
}

/** Walk the object tree and remove every leaf whose condition fails.
 *  Groups that lose all children are pruned; objects without a condition
 *  pass through unchanged. */
export function applyPrintConditions(
  objects: readonly LabelObject[],
  valueOf: (variableId: string) => string,
  lookupByName?: (variableName: string) => string | undefined,
): LabelObject[] {
  const out: LabelObject[] = [];
  for (const obj of objects) {
    if (obj.printCondition && !evaluatePrintCondition(obj.printCondition, valueOf, lookupByName)) continue;
    if (!isGroup(obj)) {
      out.push(obj);
      continue;
    }
    const children = applyPrintConditions(obj.children, valueOf, lookupByName);
    if (children.length === 0) continue;
    out.push(children.length === obj.children.length ? obj : { ...obj, children });
  }
  return out;
}

/** Walk the tree and rewrite every condition after a variable removal:
 *  rules referencing missing variables are dropped, and an empty condition
 *  is cleared. Identity when nothing changes. */
export function pruneConditionsInTree(
  objects: readonly LabelObject[],
  variableIds: ReadonlySet<string>,
): readonly LabelObject[] {
  let changed = false;
  const next = objects.map((obj) => {
    if (isGroup(obj)) {
      const children = pruneConditionsInTree(obj.children, variableIds);
      if (children === obj.children) return obj;
      changed = true;
      return { ...obj, children: [...children] };
    }
    if (!obj.printCondition) return obj;
    const sanitised = sanitisePrintCondition(obj.printCondition, variableIds);
    if (sanitised === obj.printCondition) return obj;
    changed = true;
    const { printCondition: _removed, ...rest } = obj;
    return sanitised ? { ...rest, printCondition: sanitised } : rest;
  });
  return changed ? next : objects;
}
