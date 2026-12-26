import { markedForLabel, unmarked } from "../types/LabelMark";
import {
  baseVariableOf,
  isCompositeVariable,
  isExpressionVariable,
  labelIndexOf,
  markerOf,
  type PrintedVariable,
} from "../types/Variable";
import { evaluateFormula } from "./formula";
import { renderComposite } from "./compositeTemplate";
import { applyTransforms } from "./transforms";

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
 *  yields undefined (the marker stays literal) and a formula error falls back
 *  to the variable's plain value.
 *
 *  On a row of separate labels, lookups made while evaluating a marked copy
 *  prefer the copy of the same label over the unmarked (first-label) variable,
 *  so formulas and source content read the label's own record. Results that
 *  hit a cycle/depth guard are never cached: they depend on the entry point,
 *  and a later lookup from a different side must compute its own fallback.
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
  const varCache = new Map<string, string>();
  const srcCache = new Map<string, string>();
  const stack = new Set<string>();
  let guardHits = 0;

  const valueOf = (name: string, depth: number, label?: number): string | undefined => {
    const baseName = unmarked(name) ?? name;
    // A lookup carrying a label context resolves the same-name variable of that
    // label, even when the name in a printed source/copy was marked for another
    // one. A top-level lookup keeps an exact marked name first.
    const variable =
      label === undefined
        ? (byName.get(name) ?? byName.get(baseName))
        : label > 0
          ? (byName.get(markedForLabel(baseName, label)) ?? byName.get(baseName) ?? byName.get(name))
          : (byName.get(baseName) ?? byName.get(name));
    if (variable) {
      if (mode === "schema") return markerOf(baseVariableOf(variable).name);
      const plain = (): string => base(variable) ?? variable.defaultValue;
      const ownLabel = labelIndexOf(variable);
      const ctxLabel = ownLabel > 0 ? ownLabel : (label ?? 0);
      const varKey = `${ctxLabel}\u0000${variable.name}`;
      const stackKey = `v:${variable.name}`;
      if (depth > 32 || stack.has(stackKey)) {
        guardHits++;
        return applyTransforms(plain(), variable.transforms);
      }
      const cached = varCache.get(varKey);
      if (cached !== undefined) return cached;
      if (!isExpressionVariable(variable) && !isCompositeVariable(variable)) {
        const value = applyTransforms(plain(), variable.transforms);
        varCache.set(varKey, value);
        return value;
      }
      stack.add(stackKey);
      const hitsBefore = guardHits;
      const computed = isCompositeVariable(variable)
        ? {
            ok: true as const,
            value: renderComposite(variable.compositeSegments ?? [], {
              valueOf: (name) => valueOf(name, depth + 1, ctxLabel) ?? "",
            }),
          }
        : evaluateFormula(variable.formula ?? "", {
            lookup: (other) => valueOf(other, depth + 1, ctxLabel),
            now,
          });
      stack.delete(stackKey);
      const value = applyTransforms(computed.ok ? computed.value : plain(), variable.transforms);
      if (guardHits === hitsBefore) varCache.set(varKey, value);
      return value;
    }
    // Named text sources resolve after variables, so a variable always wins a
    // name. A cyclic lookup returns undefined: the marker stays literal and
    // nothing caches a context-dependent value.
    if (sources?.has(name)) {
      if (mode === "schema") return markerOf(name);
      const sourceKey = `${label ?? 0}\u0000${name}`;
      if (depth > 32 || stack.has(`s:${sourceKey}`)) {
        guardHits++;
        return undefined;
      }
      const cached = srcCache.get(sourceKey);
      if (cached !== undefined) return cached;
      stack.add(`s:${sourceKey}`);
      const hitsBefore = guardHits;
      const rendered = sources.resolve(name, (other) => valueOf(other, depth + 1, label));
      stack.delete(`s:${sourceKey}`);
      const value = rendered ?? "";
      if (guardHits === hitsBefore) srcCache.set(sourceKey, value);
      return value;
    }
    return undefined;
  };

  return (name) => valueOf(name, 0);
}