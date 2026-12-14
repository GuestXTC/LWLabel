/**
 * Pure print-form helpers: answer seeding, validation and the in-memory
 * override that feeds answers into the existing variable pipeline.
 *
 * Nothing here touches the store or the print engine. The override works by
 * replacing the targeted variables' `defaultValue` on copies, so every
 * downstream channel (ZPL ^FN, canvas capture, TSPL/GDI, preview) consumes
 * the answer through its existing default-value path without new branches.
 */
import type { PrintFormDefinition, PrintFormField } from "../types/PrintForm";
import type { Variable } from "../types/Variable";

/** Field id -> raw string answer. Checkboxes use "1" / "". */
export type FormAnswers = Record<string, string>;

const TEXTUAL_TYPES = new Set(["text", "number", "date", "select", "scanner"]);

/** Answers seeded with each bound variable's current default. */
export function initialFormAnswers(form: PrintFormDefinition, variables: readonly Variable[]): FormAnswers {
  const byId = new Map(variables.map((v) => [v.id, v]));
  const answers: FormAnswers = {};
  for (const field of form.fields) {
    const variable = byId.get(field.variableId);
    answers[field.id] = variable?.defaultValue ?? "";
  }
  return answers;
}

/**
 * Validate answers. Returns a map of field id -> error key (empty map when
 * the form is valid). Error keys are resolved to translated text by the UI.
 */
export function validateFormAnswers(form: PrintFormDefinition, answers: FormAnswers): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of form.fields) {
    const value = answers[field.id] ?? "";
    if (!field.required) continue;
    if (field.type === "checkbox") {
      if (value !== "1") errors[field.id] = "required";
    } else if (TEXTUAL_TYPES.has(field.type) && value.trim() === "") {
      errors[field.id] = "required";
    }
  }
  return errors;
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
  for (const field of form.fields) {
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
  const fields = form.fields.filter((f) => liveIds.has(f.variableId));
  if (fields.length === 0) return null;
  return fields.length === form.fields.length ? form : { fields };
}

/** Variables not yet used by a form field, in store order. */
export function availableVariablesForForm(
  variables: readonly Variable[],
  form: PrintFormDefinition | null,
): Variable[] {
  const used = new Set((form?.fields ?? []).map((f: PrintFormField) => f.variableId));
  return variables.filter((v) => !used.has(v.id));
}
