import type { ColumnMapping, Variable } from "../types/Variable";

/** How a field gets its value at print time:
 *  - constant: fixed default baked into the design,
 *  - manual: operator types it in the print form (`prompt` set),
 *  - database: bound to a dataset column. */
export type FieldInputMode = "constant" | "manual" | "database";

export function inputModeOf(
  variable: Pick<Variable, "id" | "prompt">,
  columnMapping: Pick<ColumnMapping, "bindings"> | null,
): FieldInputMode {
  if (columnMapping && columnMapping.bindings[variable.id] !== undefined) return "database";
  if ((variable.prompt ?? "").trim() !== "") return "manual";
  return "constant";
}

export interface SwitchInputOptions {
  /** Column header used when switching to database mode. */
  column?: string;
  /** Prompt used when switching to manual mode; defaults to the variable name. */
  prompt?: string;
  /** Reminder text used when switching to constant mode. */
  defaultValue?: string;
}

export interface SwitchInputResult {
  variable: Variable;
  columnMapping: ColumnMapping | null;
  changed: boolean;
}

/** Switches one field between database/manual/constant while preserving its
 *  identity, transforms, validation rules and every `«name»` reference in the
 *  design. The input arrays/objects are never mutated. */
export function switchFieldInputMode(
  variable: Variable,
  columnMapping: ColumnMapping | null,
  mode: FieldInputMode,
  options: SwitchInputOptions = {},
): SwitchInputResult {
  const prevMode = inputModeOf(variable, columnMapping);
  let nextVariable: Variable = variable;
  let nextMapping: ColumnMapping | null = columnMapping;

  // Clear the previous mode's exclusive marker first.
  if (prevMode === "database" && columnMapping?.bindings[variable.id] !== undefined) {
    const { [variable.id]: _drop, ...bindings } = columnMapping.bindings;
    void _drop;
    nextMapping = { ...columnMapping, bindings };
  }
  if (prevMode === "manual" && variable.prompt !== undefined) {
    const { prompt: _drop, ...rest } = nextVariable;
    void _drop;
    nextVariable = rest;
  }

  if (mode === "manual") {
    const prompt = options.prompt ?? nextVariable.prompt ?? nextVariable.name;
    if (prompt.trim() !== "") nextVariable = { ...nextVariable, prompt };
  } else if (mode === "constant") {
    if (options.defaultValue !== undefined) {
      nextVariable = { ...nextVariable, defaultValue: options.defaultValue };
    }
  } else {
    const column = options.column ?? columnMapping?.bindings[variable.id];
    if (column !== undefined && column !== "") {
      const base: ColumnMapping = nextMapping ?? { bindings: {}, headerSnapshot: [] };
      nextMapping = { ...base, bindings: { ...base.bindings, [variable.id]: column } };
    }
  }

  const changed =
    JSON.stringify(nextVariable) !== JSON.stringify(variable) ||
    JSON.stringify(nextMapping) !== JSON.stringify(columnMapping);
  return { variable: nextVariable, columnMapping: nextMapping, changed };
}