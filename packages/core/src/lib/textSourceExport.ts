import type { LabelObject } from "../types/Group";
import { isExpressionVariable, type Variable } from "../types/Variable";
import { EMPTY_TEXT_SOURCES, expandTextSourcesInObjects, textSourcesOf, type TextSources } from "./textSource";
import { makeVariableValueOf } from "./variableFormula";
import { textSourceLookup, type ClockResolveCtx, type CtrlParity } from "./markerResolve";
import type { PrintedRow } from "./repeatCopies";

/**
 * Export-side evaluation of the dynamic pieces ZPL cannot compute itself:
 * `expr` variables and named text sources.
 *
 * The printer has no formula engine, so both are resolved here:
 * - a text-source marker `«name»` is inlined with the source's raw content
 *   (recursively), leaving variables as markers so the existing `^FN` / `^FE`
 *   embed machinery keeps supplying per-row dataset values;
 * - an `expr` variable's `defaultValue` is replaced by its computed value, so
 *   every existing default/header/recall path emits the computed text.
 */

export function makeExportValueOf<V extends Variable>(
  variables: readonly V[],
  base: (variable: V) => string,
  sources: TextSources = EMPTY_TEXT_SOURCES,
  now: Date = new Date(),
  clock?: ClockResolveCtx,
  ctrl: CtrlParity = "byte",
): (name: string) => string | undefined {
  const src = textSourceLookup(sources, clock ?? { now }, ctrl);
  return makeVariableValueOf(variables, (v) => base(v as V), "preview", now, src);
}

/** Variables with each `expr` variable's default replaced by its computed value
 *  and each transformed variable's default replaced by its transformed value.
 *  Identity-preserving when no variable needs export-side evaluation. */
export function withExpressionDefaults<V extends Variable>(
  variables: readonly V[],
  sources: TextSources = EMPTY_TEXT_SOURCES,
  now: Date = new Date(),
): readonly V[] {
  const needsValue = (v: V): boolean =>
    isExpressionVariable(v) || (v.transforms !== undefined && v.transforms.length > 0);
  if (!variables.some(needsValue)) return variables;
  const valueOf = makeExportValueOf(variables, (v) => v.defaultValue, sources, now);
  return variables.map((v) => (needsValue(v) ? { ...v, defaultValue: valueOf(v.name) ?? v.defaultValue } : v));
}

/** The row as ZPL emits it: text-source references inlined and expression
 *  variables' defaults computed. Identity-preserving when nothing changes. */
export function normalizeExportRow(row: PrintedRow, now: Date = new Date()): PrintedRow {
  const sources = textSourcesOf(row.objects, row.variables);
  const variables = withExpressionDefaults(row.variables, sources, now);
  const expanded = expandTextSourcesInObjects(row.objects, sources);
  const objects = expanded === row.objects ? row.objects : ([...expanded] as LabelObject[]);
  if (variables === row.variables && objects === row.objects) return row;
  return { ...row, variables, objects };
}