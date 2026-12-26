import { z } from "zod";

/** One declarative validation rule attached to a variable. Every rule works on
 *  the final printed value (after binding, formula and transforms), so the
 *  editor, the desktop gate and the server gate all judge the same text. */
export const fieldRuleSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("length"),
    /** Minimum length in Unicode code points (inclusive). */
    min: z.number().int().min(0).optional(),
    /** Maximum length in Unicode code points (inclusive). */
    max: z.number().int().min(0).optional(),
    severity: z.enum(["error", "warning"]).optional(),
    message: z.string().optional(),
  }),
  z.object({
    type: z.literal("range"),
    min: z.number().optional(),
    max: z.number().optional(),
    severity: z.enum(["error", "warning"]).optional(),
    message: z.string().optional(),
  }),
  z.object({
    type: z.literal("regex"),
    pattern: z.string(),
    flags: z.string().optional(),
    severity: z.enum(["error", "warning"]).optional(),
    message: z.string().optional(),
  }),
  z.object({
    type: z.literal("mask"),
    /** `#` digit, `A` A-Z, `a` a-z, `*` any single character; other characters
     *  are literals. The whole value must match. */
    mask: z.string(),
    severity: z.enum(["error", "warning"]).optional(),
    message: z.string().optional(),
  }),
]);

export type FieldRule = z.infer<typeof fieldRuleSchema>;