/**
 * Print-time data entry form model.
 *
 * A print form is a designer-built set of input controls shown before the
 * label leaves the app. Each field feeds one variable: the answer overrides
 * the variable's default for that print, in memory only. The model is pure
 * data with no view or print-engine imports, so it round-trips through the
 * design file and the store without coupling.
 */
import { z } from "zod";

/** Built-in print controls not bound to a variable. */
export const PRINT_FORM_BUILTIN_TYPES = ["quantity", "startSerial", "printer"] as const;
export type PrintFormBuiltinType = (typeof PRINT_FORM_BUILTIN_TYPES)[number];

/** Control types the runtime form can render. */
export const PRINT_FORM_FIELD_TYPES = [
  "text",
  "number",
  "date",
  "select",
  "checkbox",
  "scanner",
  "signature",
  "image",
  ...PRINT_FORM_BUILTIN_TYPES,
] as const;

export type PrintFormFieldType = (typeof PRINT_FORM_FIELD_TYPES)[number];

export function isBuiltinFormFieldType(type: string): type is PrintFormBuiltinType {
  return (PRINT_FORM_BUILTIN_TYPES as readonly string[]).includes(type);
}

export const printFormFieldSchema = z.object({
  id: z.string(),
  /** Id of the variable this field feeds; empty for built-in controls. */
  variableId: z.string(),
  type: z.enum(PRINT_FORM_FIELD_TYPES),
  /** Must be answered (or checked) before the print continues. */
  required: z.boolean(),
  /** Options for `select`; ignored by the other controls. */
  options: z.array(z.string()),
  /** Helper text shown inside/under the runtime control. */
  placeholder: z.string().optional(),
  /** Explicit tab order (lower first); omitted fields follow in array order. */
  order: z.number().int().min(0).optional(),
  /** 1-based wizard step for multi-step forms; omitted fields are step 1. */
  step: z.number().int().min(1).optional(),
  /** Clear this field after a successful print while other fields keep their
   *  remembered values. */
  clearAfterPrint: z.boolean().optional(),
  /** Field id whose answer drives this field's visibility/options. */
  dependsOn: z.string().optional(),
  /** Show only when the dependency's answer equals this value. When omitted,
   *  a non-empty dependency answer shows the field. */
  showWhen: z.string().optional(),
  /** For `select` + `dependsOn`: options keyed by the dependency's answer.
   *  Missing keys fall back to `options`. */
  optionsByValue: z.record(z.string(), z.array(z.string())).optional(),
});

export type PrintFormField = z.infer<typeof printFormFieldSchema>;

/** When the runtime form is shown: once for the whole job, or again before
 *  every record in a batch (flow data such as lot/serial per row). */
export const PRINT_FORM_TRIGGERS = ["once", "perRecord"] as const;
export type PrintFormTrigger = (typeof PRINT_FORM_TRIGGERS)[number];

export const printFormSchema = z.object({
  fields: z.array(printFormFieldSchema),
  /** Omitted means "once" (batch shares one set of answers). */
  trigger: z.enum(PRINT_FORM_TRIGGERS).optional(),
});

export type PrintFormDefinition = z.infer<typeof printFormSchema>;

/** Empty form: the designer treats this the same as "no form yet". */
export const EMPTY_PRINT_FORM: PrintFormDefinition = { fields: [] };
