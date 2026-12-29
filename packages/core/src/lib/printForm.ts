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

const TEXTUAL_TYPES = new Set(["text", "number", "date", "select", "scanner", "printer"]);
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
export function fieldOptions(field: PrintFormField, answers: FormAnswers): string[] {
  if (field.dependsOn !== undefined && field.optionsByValue !== undefined) {
    const key = answers[field.dependsOn] ?? "";
    const linked = field.optionsByValue[key];
    if (linked !== undefined) return linked;
  }
  return field.options;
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
export function validateFieldAnswers(
  fields: readonly PrintFormField[],
  answers: FormAnswers,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (!isFormFieldVisible(field, answers)) continue;
    const value = answers[field.id] ?? "";
    if (field.type === "checkbox") {
      if (field.required && value !== "1") errors[field.id] = "required";
      continue;
    }
    if (IMAGE_TYPES.has(field.type)) {
      const trimmed = value.trim();
      if (trimmed === "") {
        if (field.required) errors[field.id] = "required";
      } else if (!IMAGE_DATA_URL.test(trimmed)) {
        errors[field.id] = "invalid";
      }
      continue;
    }
    if (field.type === "quantity" || field.type === "startSerial") {
      const trimmed = value.trim();
      if (trimmed === "") {
        if (field.required) errors[field.id] = "required";
      } else {
        const parsed = Number(trimmed);
        const min = field.type === "quantity" ? 1 : 0;
        const max = field.type === "quantity" ? 99_999_999 : Number.MAX_SAFE_INTEGER;
        if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
          errors[field.id] = "invalidNumber";
        }
      }
      continue;
    }
    if (field.required && TEXTUAL_TYPES.has(field.type) && value.trim() === "") {
      errors[field.id] = "required";
    }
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
    if (BUILTIN_TYPES.has(field.type) || isBuiltinFormFieldType(field.type)) continue;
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
    (f) => isBuiltinFormFieldType(f.type) || liveIds.has(f.variableId),
  );
  if (fields.length === 0) return null;
  return fields.length === form.fields.length ? form : { ...form, fields };
}

/** Variables not yet used by a form field, in store order. */
export function availableVariablesForForm(
  variables: readonly Variable[],
  form: PrintFormDefinition | null,
): Variable[] {
  const used = new Set(
    (form?.fields ?? [])
      .filter((f) => !isBuiltinFormFieldType(f.type))
      .map((f: PrintFormField) => f.variableId),
  );
  return variables.filter((v) => !used.has(v.id));
}
