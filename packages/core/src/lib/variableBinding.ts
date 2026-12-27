import type { LabelObject } from "../types/Group";
import { baseVariableOf, bindingId, labelIndexOf, markerOf, recordsRead, type ColumnMapping, type PrintedVariable, type Variable } from "../types/Variable";
import { extractTemplateRefs, resolveTemplateMarkers } from "./fnTemplate";
import { makeVariableValueOf } from "./variableFormula";
import { printStart, recordsOfPrint, recordsPerPrint, type AcrossLabel } from "./labelsAcross";
import { channelDatesFrom, hasClockMarkers, resolveClockMarkers } from "./fcTemplate";
import { clockDatesThunk, resolveMarkerChain, textSourceLookup, type CtrlParity, type ClockResolveCtx } from "./markerResolve";
import type { TextSources } from "./textSource";
import { applyDynamicImage, type DynamicImageObject } from "./variableImage";
import type { DocumentScripts } from "../types/LabelConfig";
import { applyHookToRecord } from "./scriptEngine";

// Chain internals live in markerResolve (a leaf module): this module sits in
// the registry's own init chain (typedContent/preflight/variableField import
// it), so it must never import the registry back. Capability flags therefore
// arrive as caller params (see `ctrl` / `ctrlParityOf`).
export { clockCtxFromLabel, resolveContentPreview, type ClockResolveCtx, type CtrlParity } from "./markerResolve";

/** Read `props.content` if present and string-typed; one place for the
 *  unsafe cast that consumers walking heterogeneous trees share. */
export function getObjectStringContent(obj: LabelObject): string | undefined {
  const c = (obj as { props?: { content?: unknown } }).props?.content;
  return typeof c === "string" ? c : undefined;
}

/** `preview` = actual print value, `schema` = `«name»` placeholder. */
export type RenderMode = "preview" | "schema";

/** Empty dataset cells render as empty (no defaultValue fallback). */
export function resolveVariableValue(
  variable: PrintedVariable,
  active: ActiveRow | null,
  mode: RenderMode = "preview",
): string {
  if (mode === "schema") return markerOf(baseVariableOf(variable).name);
  return (active && boundCell(variable, active)) ?? variable.defaultValue;
}

/** One marker resolver over every variable of the label, with `expr` variables
 *  evaluated from their formula; see variableFormula. */
export { makeVariableValueOf } from "./variableFormula";

/** The cell the variable's label reads, undefined where the variable is bound to no column. */
function boundCell(variable: Pick<PrintedVariable, "id" | "source">, active: ActiveRow): string | undefined {
  const idx = boundColumnIndex(variable, active, active.mapping);
  return idx === -1 ? undefined : active.records[labelIndexOf(variable)]?.[idx] ?? "";
}

export type VariableSource = "bound" | "orphan" | "default";

/** bound=header exists in the dataset, orphan=bound to missing header, default=unbound. */
export function getVariableSource(
  variable: Pick<PrintedVariable, "id" | "source">,
  dataset: { headers: readonly string[] } | null,
  columnMapping: ColumnMapping | null,
): VariableSource {
  const header = columnMapping?.bindings[bindingId(variable)];
  if (header === undefined) return "default";
  if (!dataset) return "default";
  return dataset.headers.includes(header) ? "bound" : "orphan";
}

/** False when: no dataset, schema mode, unbound, or orphan. */
export function shouldShowFallbackTint(
  variable: Pick<PrintedVariable, "id" | "source"> | undefined,
  dataset: { headers: readonly string[] } | null,
  columnMapping: ColumnMapping | null,
  mode: RenderMode,
): boolean {
  if (mode !== "preview") return false;
  if (!dataset) return false;
  if (!variable) return false;
  return getVariableSource(variable, dataset, columnMapping) !== "bound";
}

/** Recurse leaves through applyBindingToObject; preserves group structure. */
export function applyBindingToTree<T extends LabelObject>(
  objects: readonly T[],
  variables: readonly PrintedVariable[],
  active: ActiveRow | null,
  mode: RenderMode = "preview",
  /** Shared clock context so every leaf sees the same instant and the
   *  same label-level ^SO offsets. */
  clock?: ClockResolveCtx,
  /** Per-leaf control-byte emitter parity (`ctrlParityFor`); see
   *  applyBindingToObject. */
  ctrlParityOf?: (obj: LabelObject) => CtrlParity,
  /** Named text sources of the page: `«name»` markers referencing them resolve
   *  to the source's content with its own markers resolved. */
  sources?: TextSources,
): T[] {
  // Lift once per tree so all leaves share one instant + offsets.
  const now = clock?.now ?? new Date();
  const dates = clock?.dates ?? channelDatesFrom(
    now,
    clock?.secondaryOffset,
    clock?.tertiaryOffset,
  );
  const shared: ClockResolveCtx = { dates, now };
  return objects.map((o) => {
    const asGroup = o as unknown as { type?: string; children?: readonly T[] };
    if (asGroup.type === "group" && Array.isArray(asGroup.children)) {
      const nextChildren = applyBindingToTree(asGroup.children, variables, active, mode, shared, ctrlParityOf, sources);
      return { ...o, children: nextChildren } as T;
    }
    return applyBindingToObject(o, variables, active, mode, shared, ctrlParityOf?.(o) ?? "literal", sources);
  });
}

/** The records one print of the page reads, by label: one each on a row of separate labels, one alone on any other page.
 *  A print the dataset does not fill holds fewer than the row has labels. */
export interface ActiveRow {
  headers: readonly string[];
  records: readonly (readonly string[])[];
  mapping: Pick<ColumnMapping, "bindings">;
}

/** Dataset column a variable is bound to, or -1 when unbound / the header is
 *  missing from the dataset. The one place for the binding→column lookup. */
export function boundColumnIndex(
  variable: Pick<PrintedVariable, "id" | "source">,
  dataset: { headers: readonly string[] } | null,
  columnMapping: Pick<ColumnMapping, "bindings"> | null,
): number {
  const header = columnMapping?.bindings[bindingId(variable)];
  if (header === undefined || !dataset) return -1;
  return dataset.headers.indexOf(header);
}

/** Print-time resolution of `raw` for a specific dataset row: clock markers via
 *  the primary clock at `now` (offsets shift real dates, never width or
 *  validity), variable markers via the row's bound cell (an empty cell prints
 *  empty) or the default when unbound / `rowIdx < 0`. Unknown markers stay
 *  literal. */
export function resolveForRow(
  raw: string,
  rowIdx: number,
  variables: readonly PrintedVariable[],
  dataset: { headers: readonly string[]; rows: readonly (readonly string[])[] } | null,
  columnMapping: ColumnMapping | null,
  now: Date = new Date(),
  sources?: TextSources,
  scripts?: DocumentScripts,
): string {
  let next = raw;
  if (hasClockMarkers(next)) {
    next = resolveClockMarkers(next, channelDatesFrom(now, undefined, undefined));
  }
  const byName = new Map(variables.map((v) => [v.name, v]));
  const src = textSourceLookup(sources, { now }, "literal");
  const rowCells = rowIdx >= 0 && dataset && scripts
    ? scriptedRowCells(dataset.headers, dataset.rows[rowIdx] ?? [], scripts, rowIdx)
    : null;
  const valueOf = makeVariableValueOf(variables, (v) => {
    if (rowIdx >= 0 && dataset) {
      const col = boundColumnIndex(v, dataset, columnMapping);
      if (col >= 0) return rowCells ? rowCells[col] ?? "" : dataset.rows[rowIdx]?.[col] ?? "";
    }
    return v.defaultValue;
  }, "preview", now, src);
  return resolveTemplateMarkers(next, (name) => (byName.has(name) || src?.has(name) ? valueOf(name) : undefined));
}

/** The indexes of the records the label at `labelIndex` prints. */
function recordsOnLabel(labelIndex: number, variables: readonly PrintedVariable[], dataset: { rows: readonly unknown[] }): number[] {
  const perPrint = recordsRead(variables);
  return dataset.rows.flatMap((_, index) => (index % perPrint === labelIndex ? [index] : []));
}

/** The indexes of the records the markers in `texts` read, on the label the highest of their variables sits. */
export function recordsReadBy(texts: readonly string[], variables: readonly PrintedVariable[], dataset: { rows: readonly unknown[] }): number[] {
  const names = new Set(texts.flatMap(extractTemplateRefs));
  const labelIndex = variables.reduce((highest, v) => (names.has(v.name) ? Math.max(highest, labelIndexOf(v)) : highest), 0);
  return recordsOnLabel(labelIndex, variables, dataset);
}

/** Every value a variable's marker can substitute at print time: its default
 *  plus, when bound, the cells of its dataset column in the records its label prints.
 *  `variables` are those of the print. One tested place for the column-lookup/row-walk that validation consumers share. */
export function variableSubstitutions(
  variable: PrintedVariable,
  variables: readonly PrintedVariable[],
  dataset: { headers: readonly string[]; rows: readonly (readonly string[])[] } | null,
  columnMapping: ColumnMapping | null,
): string[] {
  const out = [variable.defaultValue];
  const col = boundColumnIndex(variable, dataset, columnMapping);
  if (col === -1 || !dataset) return out;
  for (const index of recordsOnLabel(labelIndexOf(variable), variables, dataset)) {
    // An empty cell prints as empty (no default fallback), so it IS a
    // substitution; a short row's missing cell prints empty too.
    out.push(dataset.rows[index]?.[col] ?? "");
  }
  return out;
}

interface ActiveDataset {
  headers: readonly string[];
  rows: readonly (readonly string[])[];
  activeRowIndex: number;
}

/** Apply onRecord then onProcess to one data row. Failures keep the last good
 *  cells so preview never crashes; the script workbench surfaces the error. */
export function scriptedRowCells(
  headers: readonly string[],
  cells: readonly string[],
  scripts: DocumentScripts | undefined,
  index = 0,
): readonly string[] {
  if (!scripts) return cells;
  let current: readonly string[] = cells;
  const recordSource = (scripts.onRecord ?? "").trim();
  const processSource = (scripts.onProcess ?? "").trim();
  if (!recordSource && !processSource) return cells;
  if (recordSource) {
    const hooked = applyHookToRecord(recordSource, "onRecord", headers, current, undefined, index);
    if (hooked?.result.ok) current = hooked.cells;
  }
  if (processSource) {
    const hooked = applyHookToRecord(processSource, "onProcess", headers, current, undefined, index);
    if (hooked?.result.ok) current = hooked.cells;
  }
  return current;
}

/** Apply document record/process hooks to an entire dataset. Returns the same
 *  object when nothing is configured or no cell changed. */
export function scriptedRows<T extends { headers: readonly string[]; rows: readonly (readonly string[])[] }>(
  dataset: T,
  scripts: DocumentScripts | undefined,
  startIndex = 0,
): T {
  if (!scripts) return dataset;
  if (!(scripts.onRecord ?? "").trim() && !(scripts.onProcess ?? "").trim()) return dataset;
  let changed = false;
  const rows = dataset.rows.map((row, i) => {
    const next = scriptedRowCells(dataset.headers, row, scripts, startIndex + i);
    if (next !== row) changed = true;
    return next;
  });
  return changed ? { ...dataset, rows } : dataset;
}

/** The records of the print of `label` that reads the active one, null without dataset, mapping or active record. */
export function buildActiveRow(dataset: ActiveDataset | null, columnMapping: ColumnMapping | null, label: AcrossLabel): ActiveRow | null {
  if (!dataset || !columnMapping || !dataset.rows[dataset.activeRowIndex]) return null;
  const perPrint = recordsPerPrint(label);
  const start = printStart(dataset.activeRowIndex, perPrint);
  const rawRecords = recordsOfPrint(dataset.rows, start, perPrint);
  let records: readonly (readonly string[])[] = rawRecords;
  const scripts = (label as { scripts?: DocumentScripts }).scripts;
  if (scripts && ((scripts.onRecord ?? "").trim() || (scripts.onProcess ?? "").trim())) {
    records = rawRecords.map((row, i) => scriptedRowCells(dataset.headers, row, scripts, start + i));
  }
  return { headers: dataset.headers, records, mapping: columnMapping };
}

/** The active record alone, for a reader that shows the dataset and no print. */
export function buildActiveRecord(
  dataset: ActiveDataset | null,
  columnMapping: ColumnMapping | null,
  scripts?: DocumentScripts,
): ActiveRow | null {
  const record = dataset?.rows[dataset.activeRowIndex];
  if (!dataset || !columnMapping || !record) return null;
  return {
    headers: dataset.headers,
    records: [scripts ? scriptedRowCells(dataset.headers, record, scripts, dataset.activeRowIndex) : record],
    mapping: columnMapping,
  };
}

/** The bound cell of the active record, undefined where no record is active or the variable reads no present column.
 *  A present but empty cell yields "", and unlike resolveVariableValue no default is folded in, so editor hints pick their own. */
export function activeCellValue(
  variable: Pick<Variable, "id">,
  active: ActiveRow | null,
): string | undefined {
  return active ? boundCell(variable, active) : undefined;
}

/** Identity-preserving: returns same ref when unbound or unchanged. */
export function applyBindingToObject<T extends LabelObject>(
  obj: T,
  variables: readonly PrintedVariable[],
  active: ActiveRow | null = null,
  mode: RenderMode = "preview",
  /** Lazy-initialised inside the clock branch. */
  clock?: ClockResolveCtx,
  /** Emitter parity for control bytes (`ctrlParityFor(obj)`); default keeps a
   *  chip literal, matching export on incapable types. */
  ctrl: CtrlParity = "literal",
  /** Named text sources of the page: `«name»` markers referencing them resolve
   *  to the source's content with its own markers resolved. */
  sources?: TextSources,
): T {
  const content = getObjectStringContent(obj);

  // Content is the only source: `«name»` markers (single known marker is the
  // derived single-bind, others are templates) resolve to the variable value,
  // exactly as `fdFieldFor`/`classifyField` decide on export, so preview and
  // export can never diverge. Clock/control resolve in preview mode only
  // (export emits ^FC / ^FH itself).
  const byName = new Map(variables.map((v) => [v.name, v]));
  const now = clock?.now ?? new Date();
  const shared: ClockResolveCtx = { ...clock, now };
  const src = textSourceLookup(sources, shared, ctrl);
  const valueOf = makeVariableValueOf(
    variables,
    (v) => (active && boundCell(v, active)) ?? v.defaultValue,
    mode,
    now,
    src,
  );

  // No string content: an image can still follow a field (variable image).
  if (content === undefined) {
    if ((obj as { type?: string }).type === "image") {
      return applyDynamicImage(obj as unknown as DynamicImageObject, (name) => valueOf(name) ?? "") as unknown as T;
    }
    return obj;
  }

  const next = resolveMarkerChain(
    content,
    (name) => (byName.has(name) || src?.has(name) ? valueOf(name) : undefined),
    mode === "preview" ? clockDatesThunk(shared) : null,
    ctrl,
  );
  if (next === content) return obj;
  const props = (obj as { props: object }).props;
  return {
    ...obj,
    props: { ...props, content: next },
  } as unknown as T;
}

/** A record keyed by variable id, moved to the variables that hold the same ^FN slots. `lost` counts the entries whose variable or slot is gone. */
export function remapRecordByFn<T>(
  prevVariables: readonly Variable[],
  record: Readonly<Record<string, T>>,
  nextVariables: readonly Variable[],
): { record: Record<string, T>; lost: number } {
  const prevById = new Map(prevVariables.map((v) => [v.id, v]));
  const nextByFn = new Map(nextVariables.map((v) => [v.fnNumber, v]));
  const next: Record<string, T> = {};
  let lost = 0;
  for (const [varId, entry] of Object.entries(record)) {
    const fn = prevById.get(varId)?.fnNumber;
    const nextVar = fn === undefined ? undefined : nextByFn.get(fn);
    if (nextVar) next[nextVar.id] = entry;
    else lost++;
  }
  return { record: next, lost };
}

/** Bindings survive a source apply by the same ^FN-slot key as
 *  `variablesRenamed` in editorStateDiff; a renumbered slot loses its
 *  binding, and the diff says so. */
export function remapBindingsByFn(
  prevVariables: readonly Variable[],
  mapping: ColumnMapping | null,
  nextVariables: readonly Variable[],
): { mapping: ColumnMapping | null; remapped: number; lost: number } {
  if (!mapping) return { mapping: null, remapped: 0, lost: 0 };
  const prevById = new Map(prevVariables.map((v) => [v.id, v]));
  const nextByFn = new Map(nextVariables.map((v) => [v.fnNumber, v]));
  const bindings: Record<string, string> = {};
  let remapped = 0;
  let lost = 0;
  for (const [varId, header] of Object.entries(mapping.bindings)) {
    const fn = prevById.get(varId)?.fnNumber;
    const nextVar = fn === undefined ? undefined : nextByFn.get(fn);
    if (nextVar) {
      bindings[nextVar.id] = header;
      remapped++;
    } else {
      lost++;
    }
  }
  return { mapping: { ...mapping, bindings }, remapped, lost };
}
