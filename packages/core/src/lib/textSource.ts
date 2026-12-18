import { CLOCK_BODY_RE } from "../types/clockMarker";
import { CTRL_BODY_RE } from "../types/controlKey";
import { unmarked } from "../types/LabelMark";
import { walkObjects, type LabelObject } from "../types/Group";
import { baseVariableOf, markerRe, type PrintedVariable, type Variable } from "../types/Variable";

/**
 * Text objects as read-only variables: a leaf whose `name` is a valid formula
 * identifier becomes a named text source. Other fields reference it with the
 * same `«name»` marker as a variable, and `expr` formulas read it by name
 * (`upper(品名)`, `left(品名, 8)`). The value is the leaf's own content, with
 * its markers resolved recursively; cycles degrade to the literal marker.
 *
 * Leaf module: types + pure helpers only, so the formula and marker resolvers
 * can import it without pulling the registry in.
 */
export interface TextSources {
  /** Source reference name -> the object's raw content. */
  readonly byName: ReadonlyMap<string, string>;
}

export const EMPTY_TEXT_SOURCES: TextSources = { byName: new Map() };

/** Formula identifiers: a Unicode letter or `_`, then letters / digits / `_`. */
export const TEXT_SOURCE_NAME_RE = /^[\p{L}_][\p{L}\p{N}_]*$/u;

const CONTENT_LEAF = (obj: LabelObject): string | undefined => {
  const content = (obj as { props?: { content?: unknown } }).props?.content;
  return typeof content === "string" ? content : undefined;
};

/** A name usable both as a `«name»` marker and as a formula identifier. */
export function isValidTextSourceName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed === "") return false;
  if (/[«»\n]/.test(trimmed)) return false;
  if (CLOCK_BODY_RE.test(trimmed)) return false;
  if (CTRL_BODY_RE.test(trimmed)) return false;
  // The mark names the variable of another label on a row.
  if (unmarked(trimmed) !== null) return false;
  return TEXT_SOURCE_NAME_RE.test(trimmed);
}

export interface TextSourceEntry {
  id: string;
  name: string;
  /** Raw content, markers unresolved (the field's own editable text). */
  content: string;
}

/**
 * Named content leaves in render order. Names colliding with a variable are
 * skipped (variables win), invalid names are skipped, and the first leaf wins
 * a duplicated name. `variables` may hold PrintedVariables of a row, so both
 * the derived name and the design name count as taken.
 */
export function textSourceEntries(
  objects: readonly LabelObject[],
  variables: readonly (Variable | PrintedVariable)[],
): TextSourceEntry[] {
  const taken = new Set<string>();
  for (const v of variables) {
    taken.add(v.name);
    taken.add(baseVariableOf(v).name);
  }
  const out: TextSourceEntry[] = [];
  for (const obj of walkObjects(objects)) {
    const content = CONTENT_LEAF(obj);
    if (content === undefined) continue;
    const raw = obj.name;
    if (raw === undefined) continue;
    const name = raw.trim();
    if (!isValidTextSourceName(name) || taken.has(name)) continue;
    taken.add(name);
    out.push({ id: obj.id, name, content });
  }
  return out;
}

/** The lookup map every resolver takes. */
export function textSourcesOf(
  objects: readonly LabelObject[],
  variables: readonly (Variable | PrintedVariable)[],
): TextSources {
  const entries = textSourceEntries(objects, variables);
  if (entries.length === 0) return EMPTY_TEXT_SOURCES;
  return { byName: new Map(entries.map((e) => [e.name, e.content])) };
}

/** Why a content leaf's name cannot be referenced, or null when it can. */
export type TextSourceIssue = "invalid" | "variable" | "duplicate";

export function textSourceIssue(
  name: string,
  objects: readonly LabelObject[],
  variables: readonly Variable[],
  selfId?: string,
): TextSourceIssue | null {
  const trimmed = name.trim();
  if (trimmed === "") return null;
  if (!isValidTextSourceName(trimmed)) return "invalid";
  if (variables.some((v) => v.name.trim() === trimmed)) return "variable";
  for (const obj of walkObjects(objects)) {
    if (obj.id === selfId) continue;
    if (CONTENT_LEAF(obj) === undefined) continue;
    if ((obj.name ?? "").trim() === trimmed) return "duplicate";
  }
  return null;
}

const MAX_EXPANSION_DEPTH = 32;

function expandWithStack(content: string, byName: ReadonlyMap<string, string>, stack: Set<string>, depth: number): string {
  if (depth > MAX_EXPANSION_DEPTH || !content.includes("«")) return content;
  let touched = false;
  const out = content.replace(markerRe(), (full, name: string) => {
    if (stack.has(name)) return full;
    const raw = byName.get(name);
    if (raw === undefined) return full;
    touched = true;
    stack.add(name);
    const expanded = expandWithStack(raw, byName, stack, depth + 1);
    stack.delete(name);
    return expanded;
  });
  return touched ? out : content;
}

/**
 * Inline every `«source»` marker with the source's own content (recursively,
 * so a source may reference other sources). Only marker names present in
 * `sources` are touched; variables, clocks and unknown markers stay as-is for
 * the emitter to handle. A cyclic reference keeps its inner marker literal.
 */
export function expandTextSources(content: string, sources: TextSources): string {
  if (sources.byName.size === 0) return content;
  return expandWithStack(content, sources.byName, new Set(), 0);
}

/**
 * Apply {@link expandTextSources} to every content-bearing leaf of a tree,
 * cloning only the branches that changed (identity-preserving on no match).
 */
export function expandTextSourcesInObjects<T extends LabelObject>(objects: readonly T[], sources: TextSources): readonly T[] {
  if (sources.byName.size === 0) return objects;
  const walk = (list: readonly T[]): readonly T[] => {
    let listChanged = false;
    const out = list.map((o) => {
      const asGroup = o as unknown as { type?: string; children?: readonly T[] };
      if (asGroup.type === "group" && Array.isArray(asGroup.children)) {
        const kids = walk(asGroup.children);
        if (kids === asGroup.children) return o;
        listChanged = true;
        return { ...o, children: kids } as T;
      }
      const content = CONTENT_LEAF(o);
      if (content === undefined) return o;
      const next = expandTextSources(content, sources);
      if (next === content) return o;
      listChanged = true;
      return { ...o, props: { ...(o as { props: object }).props, content: next } } as T;
    });
    return listChanged ? out : list;
  };
  return walk(objects);
}