import { baseVariableOf, isExpressionVariable, markerOf, type PrintedVariable } from "../types/Variable";
import { evaluateFormula } from "./formula";

/** `preview` = actual print value, `schema` = `«name»` placeholder. */
export type FormulaRenderMode = "preview" | "schema";

/** Read-only values a formula/marker may look up besides variables (named
 *  text objects). `resolve` receives the caller's guarded lookup so a source
 *  may reference variables and other sources, with the same cycle/depth guard. */
export interface NamedSourceResolver {
  has(name: string): boolean;
  resolve(name: string, lookup: (name: string) => string | undefined): string | undefined;
}

/** One marker resolver over every variable of the label, with `expr` variables
 *  evaluated from their formula and optional named text sources. `base`
 *  supplies the plain value of a variable (cell, default, …); formulas read
 *  each other through the same resolver, so a chain of expressions works and a
 *  cycle degrades to the default instead of hanging. A cyclic source lookup
 *  yields undefined (the marker stays literal) and an error falls back to the
 *  source's rendered content.
 *
 *  Leaf module (types + formula only) so both the binding chain and the
 *  preview-only resolver in markerResolve can use it without an import cycle. */
export function makeVariableValueOf(
  variables: readonly PrintedVariable[],
  base: (variable: PrintedVariable) => string,
  mode: FormulaRenderMode = "preview",
  now: Date = new Date(),
  sources?: NamedSourceResolver,
): (name: string) => string | undefined {
  const byName = new Map(variables.map((v) => [v.name, v]));
  const cache = new Map<string, string>();
  const stack = new Set<string>();

  const valueOf = (name: string, depth: number): string | undefined => {
    const variable = byName.get(name);
    if (variable) {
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
    }
    // Named text sources resolve after variables, so a variable always wins a
    // name. A cyclic lookup returns undefined: the marker stays literal and
    // nothing caches a context-dependent value.
    if (sources?.has(name)) {
      const cached = cache.get(name);
      if (cached !== undefined) return cached;
      if (mode === "schema") return markerOf(name);
      if (depth > 32 || stack.has(name)) return undefined;
      stack.add(name);
      const rendered = sources.resolve(name, (other) => valueOf(other, depth + 1));
      stack.delete(name);
      const value = rendered ?? "";
      cache.set(name, value);
      return value;
    }
    return undefined;
  };

  return (name) => valueOf(name, 0);
}