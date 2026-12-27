/**
 * Conditional template pages.
 *
 * A page's condition is evaluated like an object condition, against the
 * effective variable values of the print (defaults, print-form answers, typed
 * values or one dataset record). Pages without a condition always print.
 */
import type { Page } from "../types/Group";
import type { PrintCondition } from "../types/PrintCondition";
import type { PrintedVariable } from "../types/Variable";
import { evaluatePrintCondition } from "./printCondition";
import { resolveVariableValue, type ActiveRow } from "./variableBinding";
import { makeVariableValueOf } from "./variableFormula";

/** Whether a condition holds for these variables and, on a batch print, this record. */
export function conditionHoldsForVariables(
  condition: PrintCondition,
  variables: readonly PrintedVariable[],
  active: ActiveRow | null = null,
): boolean {
  const valueOf = makeVariableValueOf(variables, (variable) =>
    active ? resolveVariableValue(variable, active) : variable.defaultValue,
  );
  const byName = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const variable of variables) {
    const value = valueOf(variable.name) ?? variable.defaultValue;
    byName.set(variable.name, value);
    byId.set(variable.id, value);
  }
  return evaluatePrintCondition(
    condition,
    (id) => byId.get(id) ?? "",
    (name) => byName.get(name),
  );
}

/** Whether a template page prints for these variable values. */
export function pagePrintsFor(
  page: Pick<Page, "printCondition">,
  variables: readonly PrintedVariable[],
  active: ActiveRow | null = null,
): boolean {
  return !page.printCondition || conditionHoldsForVariables(page.printCondition, variables, active);
}

/** The pages that print, in document order, with their original indexes. */
export function pagesForRow<P extends Pick<Page, "printCondition">>(
  pages: readonly P[],
  variables: readonly PrintedVariable[],
  active: ActiveRow | null = null,
): { page: P; index: number }[] {
  return pages.flatMap((page, index) => (pagePrintsFor(page, variables, active) ? [{ page, index }] : []));
}