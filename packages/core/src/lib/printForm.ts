/**
 * Pure print-form helpers: answer seeding, validation and the in-memory
 * override that feeds answers into the existing variable pipeline.
 *
 * Nothing here touches the store or the print engine. The override works by
 * replacing the targeted variables' `defaultValue` on copies, so every
 * downstream channel (ZPL ^FN, canvas capture, TSPL/GDI, preview) consumes
 * the answer through its existing default-value path without new branches.
 */
import {
  isBuiltinFormFieldType,
  type PrintFormDefinition,
  type PrintFormField,
  type PrintFormFieldType,
} from "../types/PrintForm";
import type { Variable } from "../types/Variable";

/** Field id -> raw string answer. Checkboxes use "1" / "". */
export type FormAnswers = Record<string, string>;

export const NON_VALUE_FORM_TYPES = new Set<string>(["button", "staticText", "groupBox", "imageDisplay"]);

const IMAGE_TYPES = new Set(["signature", "image"]);
const BUILTIN_TYPES = new Set(["quantity", "startSerial", "printer"]);
const IMAGE_DATA_URL = /^data:image\/(?:png|jpe?g|webp|gif|bmp|svg\+xml);base64,/i;

/** Visible fields grouped into ordered wizard steps (1-based `step`, default 1). */
export interface FormStep {
  step: number;
  fields: PrintFormField[];
}

export function formSteps(form: PrintFormDefinition, answers: FormAnswers): FormStep[] {
  const buckets = new Map<number, PrintFormField[]>();
  for (const field of visibleFormFields(form, answers)) {
    const step = Number.isInteger(field.step) && (field.step ?? 0) >= 1 ? (field.step as number) : 1;
    const list = buckets.get(step);
    if (list) list.push(field);
    else buckets.set(step, [field]);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([step, fields]) => ({ step, fields }));
}

/** Answers seeded with each bound variable's current default (and optional
 *  initial values for built-in quantity/start serial/printer controls). */
export function initialFormAnswers(
  form: PrintFormDefinition,
  variables: readonly Variable[],
  builtinInitial: Partial<Record<PrintFormFieldType, string>> = {},
): FormAnswers {
  const byId = new Map(variables.map((v) => [v.id, v]));
  const answers: FormAnswers = {};
  for (const field of form.fields) {
    if (NON_VALUE_FORM_TYPES.has(field.type)) {
      answers[field.id] = "";
      continue;
    }
    if (isBuiltinFormFieldType(field.type)) {
      answers[field.id] = builtinInitial[field.type] ?? "";
      continue;
    }
    const variable = byId.get(field.variableId);
    answers[field.id] = variable?.defaultValue ?? "";
  }
  return answers;
}

/** Fields in tab order: explicit `order` ascending, ties keep model order. */
export function orderedFormFields(form: PrintFormDefinition): PrintFormField[] {
  return form.fields
    .map((field, index) => ({ field, index }))
    .sort((a, b) => {
      const ao = a.field.order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.field.order ?? Number.MAX_SAFE_INTEGER;
      return ao - bo || a.index - b.index;
    })
    .map(({ field }) => field);
}

/** Whether a dependent field is currently shown. */
export function isFormFieldVisible(field: PrintFormField, answers: FormAnswers): boolean {
  if (field.dependsOn === undefined) return true;
  const dependency = (answers[field.dependsOn] ?? "").trim();
  if (field.showWhen !== undefined) return dependency === field.showWhen;
  return dependency !== "" && dependency !== "0";
}

/** Visible fields in tab order. */
export function visibleFormFields(form: PrintFormDefinition, answers: FormAnswers): PrintFormField[] {
  return orderedFormFields(form).filter((field) => isFormFieldVisible(field, answers));
}

/** Options currently offered by a select field (linked dropdown aware). */
export function fieldOptions(field: PrintFormField, answers: FormAnswers, sourceColumnOptions?: readonly string[]): string[] {
  if (field.optionSourceColumn && sourceColumnOptions) return [...sourceColumnOptions];
  if (field.dependsOn !== undefined && field.optionsByValue !== undefined) {
    const key = answers[field.dependsOn] ?? "";
    const linked = field.optionsByValue[key];
    if (linked !== undefined) return linked;
  }
  return field.options;
}

/** Display labels for options (display/value separation #310). */
export function fieldOptionLabels(field: PrintFormField, opts: readonly string[]): string[] {
  return opts.map((opt, i) => field.optionLabels?.[i] ?? opt);
}

/** Answers kept for the next form open: fields without `clearAfterPrint`
 *  retain their value, fields marked clear drop back to the supplied initial
 *  value (empty by default). The input answers object is never mutated. */
export function answersAfterPrint(
  form: PrintFormDefinition,
  answers: FormAnswers,
  initial: FormAnswers = {},
): FormAnswers {
  const next: FormAnswers = { ...answers };
  for (const field of form.fields) {
    if (!field.clearAfterPrint) continue;
    next[field.id] = initial[field.id] ?? "";
  }
  return next;
}

/** Merge remembered answers over freshly seeded defaults, only for fields
 *  that still exist in the form. */
export function mergeRememberedAnswers(
  form: PrintFormDefinition,
  seeded: FormAnswers,
  remembered: FormAnswers,
): FormAnswers {
  const fields = new Set(form.fields.map((f) => f.id));
  const next: FormAnswers = { ...seeded };
  for (const [fieldId, value] of Object.entries(remembered)) {
    if (fields.has(fieldId)) next[fieldId] = value;
  }
  return next;
}

/**
 * Validate a concrete subset of fields (one wizard step). Hidden dependent
 * fields are skipped. Error keys: `required` for an empty mandatory answer and
 * `invalid` for a signature/image answer that is not an image data URL.
 */
export function applyInputMask(raw: string, mask: string): string {
  if (!mask) return raw;
  let out = "";
  let ri = 0;
  const fits = (tok: string, ch: string): boolean => {
    if (tok === "A") return /[A-Za-z]/.test(ch);
    if (tok === "9") return /[0-9]/.test(ch);
    if (tok === "N" || tok === "X") return /[A-Za-z0-9]/.test(ch);
    return ch === tok;
  };
  for (const tok of mask) {
    const isSpecial = tok === "A" || tok === "9" || tok === "N" || tok === "X";
    if (!isSpecial) {
      if (ri < raw.length && raw[ri] === tok) ri++;
      out += tok;
      continue;
    }
    while (ri < raw.length && !fits(tok, raw[ri] ?? "")) ri++;
    if (ri >= raw.length) break;
    out += raw.charAt(ri);
    ri++;
  }
  return out;
}

export function matchesInputMask(value: string, mask: string): boolean {
  if (!mask || value === "") return true;
  return value.length === mask.length && applyInputMask(value, mask) === value;
}

/** Single-field validation error key (or null). Old keys preserved for legacy types. */
export function validateSingleFieldInput(field: PrintFormField, value: string): string | null {
  if (NON_VALUE_FORM_TYPES.has(field.type)) return null;
  const checkedVal = field.checkedValue ?? "1";
  if (field.type === "checkbox") {
    return field.required && value !== checkedVal ? "required" : null;
  }
  if (IMAGE_TYPES.has(field.type)) {
    const t = value.trim();
    if (t === "") return field.required ? "required" : null;
    return IMAGE_DATA_URL.test(t) ? null : "invalid";
  }
  const trimmed = value.trim();
  if (trimmed === "") return field.required ? "required" : null;
  if (field.maxLength !== undefined && trimmed.length > field.maxLength) return "maxLength";
  if (field.type === "quantity" || field.type === "startSerial" || field.type === "number") {
    const n = Number(trimmed);
    const isIntOnly = field.type === "quantity" || field.type === "startSerial";
    if (!Number.isFinite(n) || (isIntOnly && !Number.isInteger(n))) return "invalidNumber";
    const lo = field.numMin ?? (field.type === "quantity" ? 1 : field.type === "startSerial" ? 0 : -Infinity);
    const hi = field.numMax ?? (field.type === "quantity" ? 99_999_999 : field.type === "startSerial" ? Number.MAX_SAFE_INTEGER : Infinity);
    if (field.numMin !== undefined && n < lo && field.type === "number") return "min";
    if (field.numMax !== undefined && n > hi && field.type === "number") return "max";
    if (n < lo || n > hi) return field.type === "number" ? "min" : "invalidNumber";
  }
  if (field.inputMask && !matchesInputMask(trimmed, field.inputMask)) return "mask";
  if (field.inputPattern) {
    try {
      if (!new RegExp(field.inputPattern).test(trimmed)) return "pattern";
    } catch { /* invalid user regex: ignore */ }
  }
  return null;
}

export function validateFieldAnswers(
  fields: readonly PrintFormField[],
  answers: FormAnswers,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (!isFormFieldVisible(field, answers)) continue;
    const err = validateSingleFieldInput(field, answers[field.id] ?? "");
    if (err !== null) errors[field.id] = err;
  }
  return errors;
}

/**
 * Validate answers. Returns a map of field id -> error key (empty map when
 * the form is valid). Error keys are resolved to translated text by the UI.
 * Hidden dependent fields are not required.
 */
export function validateFormAnswers(form: PrintFormDefinition, answers: FormAnswers): Record<string, string> {
  return validateFieldAnswers(orderedFormFields(form), answers);
}

/**
 * In-memory variable override: copies of the targeted variables carry the
 * answer as their `defaultValue`. Variables without a field (or without an
 * answer key) are returned untouched. The input array is never mutated.
 */
export function applyFormAnswers(
  variables: readonly Variable[],
  form: PrintFormDefinition,
  answers: FormAnswers,
): Variable[] {
  const answerByVariable = new Map<string, string>();
  for (const field of visibleFormFields(form, answers)) {
    if (NON_VALUE_FORM_TYPES.has(field.type) || !field.variableId || BUILTIN_TYPES.has(field.type) || isBuiltinFormFieldType(field.type)) continue;
    if (!Object.prototype.hasOwnProperty.call(answers, field.id)) continue;
    answerByVariable.set(field.variableId, answers[field.id] ?? "");
  }
  if (answerByVariable.size === 0) return [...variables];
  return variables.map((v) =>
    answerByVariable.has(v.id) ? { ...v, defaultValue: answerByVariable.get(v.id) ?? "" } : v,
  );
}

/** Drop fields whose variable no longer exists; returns null when nothing remains. */
export function sanitisePrintForm(
  form: PrintFormDefinition | null,
  variables: readonly Variable[],
): PrintFormDefinition | null {
  if (!form) return null;
  const liveIds = new Set(variables.map((v) => v.id));
  const fields = form.fields.filter(
    (f) => NON_VALUE_FORM_TYPES.has(f.type) || isBuiltinFormFieldType(f.type) || (f.variableId !== "" && liveIds.has(f.variableId)),
  );
  if (fields.length === 0) return null;
  return fields.length === form.fields.length && form.fields.every((f, i) => f === fields[i]) ? form : { ...form, fields };
}

/** Variables not yet used by a form field, in store order. */
export function availableVariablesForForm(
  variables: readonly Variable[],
  form: PrintFormDefinition | null,
): Variable[] {
  const used = new Set(
    (form?.fields ?? [])
      .filter((f) => !NON_VALUE_FORM_TYPES.has(f.type) && !isBuiltinFormFieldType(f.type))
      .map((f: PrintFormField) => f.variableId),
  );
  return variables.filter((v) => !used.has(v.id));
}

/** Pure reducer for form push-button actions (#316). */
export function applyFormButtonAction(
  form: PrintFormDefinition,
  answers: FormAnswers,
  field: PrintFormField,
  initialAnswers: FormAnswers = {},
): { answers: FormAnswers; sideEffect: 'none' | 'nextStep' | 'print' | 'runScript'; script?: string; targetFieldId?: string } {
  const action = field.buttonAction ?? 'setValue';
  if (action === 'resetAll') {
    const next: FormAnswers = { ...answers };
    for (const f of form.fields) {
      if (NON_VALUE_FORM_TYPES.has(f.type)) continue;
      next[f.id] = initialAnswers[f.id] ?? (f.type === 'checkbox' ? (f.uncheckedValue ?? '') : '');
    }
    return { answers: next, sideEffect: 'none' };
  }
  if (action === 'clearField') {
    const target = field.buttonTargetField || field.id;
    return { answers: { ...answers, [target]: '' }, sideEffect: 'none', targetFieldId: target };
  }
  if (action === 'setValue') {
    const target = field.buttonTargetField || field.id;
    return { answers: { ...answers, [target]: field.buttonValue ?? '' }, sideEffect: 'none', targetFieldId: target };
  }
  if (action === 'nextStep') return { answers, sideEffect: 'nextStep' };
  if (action === 'print') return { answers, sideEffect: 'print' };
  return { answers, sideEffect: 'runScript', script: field.buttonScript ?? '' };
}

/** Equal-width grid alignment (#318). */
export function layoutFormFieldsGrid(fields: readonly PrintFormField[], cols = 2, containerWidth = 340): PrintFormField[] {
  const safeCols = Math.max(1, Math.min(4, Math.trunc(cols)));
  const width = Math.max(60, Math.floor((containerWidth - (safeCols - 1) * 12) / safeCols));
  let order = 0;
  return fields.map((f) => {
    const fullRow = f.type === 'groupBox' || f.type === 'staticText';
    const cs = fullRow ? safeCols : Math.max(1, Math.min(safeCols, Math.trunc(f.colSpan ?? 1) || 1));
    return {
      ...f,
      order: order++,
      colSpan: cs,
      fieldWidth: fullRow ? containerWidth : cs > 1 ? cs * width + (cs - 1) * 12 : width,
    };
  });
}


/** Pure reorder of field ids for drag-and-drop placement before/after a target id. */
export function reorderFieldIds(ids: readonly string[], fieldId: string, targetId: string, position: 'before' | 'after'): string[] {
  const next = [...ids];
  const from = next.indexOf(fieldId);
  if (from < 0 || !next.includes(targetId) || fieldId === targetId) return next;
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  let insertAt = next.indexOf(targetId);
  if (position === 'after') insertAt += 1;
  next.splice(insertAt, 0, moved);
  return next;
}
