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

/** Control types the runtime form can render. */
export const PRINT_FORM_FIELD_TYPES = [
  "text",
  "number",
  "date",
  "select",
  "checkbox",
  "scanner",
] as const;

export type PrintFormFieldType = (typeof PRINT_FORM_FIELD_TYPES)[number];

export const printFormFieldSchema = z.object({
  id: z.string(),
  /** Id of the variable this field feeds. */
  variableId: z.string(),
  type: z.enum(PRINT_FORM_FIELD_TYPES),
  /** Must be answered (or checked) before the print continues. */
  required: z.boolean(),
  /** Options for `select`; ignored by the other controls. */
  options: z.array(z.string()),
  /** Helper text shown inside/under the runtime control. */
  placeholder: z.string().optional(),
});

export type PrintFormField = z.infer<typeof printFormFieldSchema>;

export const printFormSchema = z.object({
  fields: z.array(printFormFieldSchema),
});

export type PrintFormDefinition = z.infer<typeof printFormSchema>;

/** Empty form: the designer treats this the same as "no form yet". */
export const EMPTY_PRINT_FORM: PrintFormDefinition = { fields: [] };
