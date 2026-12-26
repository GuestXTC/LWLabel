import { z } from "zod";

/** One ordered step of a variable's data-transformation pipeline. The printed
 *  value passes through the steps from first to last after binding/formula. */
export const transformStepSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("trim") }),
  z.object({ type: z.literal("upper") }),
  z.object({ type: z.literal("lower") }),
  z.object({
    type: z.literal("replace"),
    find: z.string(),
    replace: z.string(),
    /** Replace every occurrence (default) or only the first. */
    all: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("pad"),
    length: z.number().int().min(1),
    fill: z.string(),
    side: z.enum(["left", "right"]).optional(),
  }),
  z.object({
    type: z.literal("substr"),
    start: z.number().int().min(0),
    length: z.number().int().min(0).optional(),
  }),
  z.object({
    type: z.literal("prefix"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("suffix"),
    text: z.string(),
  }),
]);

export type TransformStep = z.infer<typeof transformStepSchema>;