import { renameFormulaRefs } from "./formula";
import { walkObjects, type LabelObject } from "../types/Group";
import type { Variable } from "../types/Variable";
import { textSourceEntries, textSourceIssue, isValidTextSourceName } from "./textSource";
import { rewriteTemplateMarkers } from "./templateObjects";

export interface RenamedTextSource {
  objects: LabelObject[];
  variables: Variable[];
}

/**
 * Rewrite `«oldName»` references (and formula identifier references) after a
 * content leaf is renamed as a text source. Returns null unless `sourceId` was
 * an active source in `beforeObjects`, the new name is usable, and it does not
 * collide with a variable or another text source. The renamed leaf itself is
 * already named in `afterObjects` (the caller applied the name change).
 */
export function renameTextSource(
  beforeObjects: readonly LabelObject[],
  afterObjects: LabelObject[],
  variables: Variable[],
  sourceId: string,
  newName: string,
): RenamedTextSource | null {
  const old = textSourceEntries(beforeObjects, variables).find((e) => e.id === sourceId);
  if (!old) return null;
  const trimmed = newName.trim();
  if (trimmed === old.name || !isValidTextSourceName(trimmed)) return null;
  if (textSourceIssue(trimmed, afterObjects, [...variables], sourceId) !== null) return null;
  const taken = Array.from(walkObjects(afterObjects)).some(
    (obj) =>
      obj.id !== sourceId &&
      typeof (obj as { props?: { content?: unknown } }).props?.content === "string" &&
      (obj.name ?? "").trim() === trimmed,
  );
  if (taken) return null;
  const renames = new Map([[old.name, trimmed]]);
  let variablesChanged = false;
  const nextVariables = variables.map((v) => {
    if (v.formula === undefined) return v;
    const formula = renameFormulaRefs(v.formula, renames);
    if (formula === v.formula) return v;
    variablesChanged = true;
    return { ...v, formula };
  });
  return {
    objects: rewriteTemplateMarkers(afterObjects, old.name, trimmed),
    variables: variablesChanged ? nextVariables : variables,
  };
}