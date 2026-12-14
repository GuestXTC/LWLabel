import { baseVariableOf, isExpressionVariable, markerOf, type PrintedVariable } from "../types/Variable";
import { evaluateFormula } from "./formula";

/** `preview` = actual print value, `schema` = `«name»` placeholder. */
export type FormulaRenderMode = "preview" | "schema";

/** One marker resolver over every variable of the label, with `expr` variables
 *  evaluated from their formula. `base` supplies the plain value of a variable
 *  (cell, default, …); formulas read each other through the same resolver, so a
 *  chain of expressions works and a cycle degrades to the default instead of
 *  hanging. Errors never throw: a bad formula prints its default.
 *
 *  Leaf module (types + formula only) so both the binding chain and the
 *  preview-only resolver in markerResolve can use it without an import cycle. */
export function makeVariableValueOf(
  variables: readonly PrintedVariable[],
  base: (variable: PrintedVariable) => string,
  mode: FormulaRenderMode = "preview",
  now: Date = new Date(),
): (name: string) => string | undefined {
  const byName = new Map(variables.map((v) => [v.name, v]));
  const cache = new Map<string, string>();
  const stack = new Set<string>();

  const valueOf = (name: string, depth: number): string | undefined => {
    const variable = byName.get(name);
    if (!variable) return undefined;
    const cached = cache.get(name);
    if (cached !== undefined) return cached;
    if (mode === "schema") return markerOf(baseVariableOf(variable).name);
    const plain = (): string => base(variable) ?? variable.defaultValue;
    if (!isExpressionVariable(variable) || depth > 32 || stack.has(name)) {
      const value = plain();
      cache.set(name, value);
      return value;
    }
    stack.add(name);
    const result = evaluateFormula(variable.formula ?? "", {
      lookup: (other) => valueOf(other, depth + 1),
      now,
    });
    stack.delete(name);
    const value = result.ok ? result.value : plain();
    cache.set(name, value);
    return value;
  };

  return (name) => valueOf(name, 0);
}
