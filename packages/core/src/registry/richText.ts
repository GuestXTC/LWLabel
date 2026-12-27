import type { PropSpecs } from "../types/propSpec";
import type { ObjectTypeCore } from "../types/ObjectType";
import { layoutRichText, type RichAlign, type RichRun } from "../lib/richTextLayout";
import { blockLineWidthDots } from "../lib/zebraTextLayout";
import { resolveFontCmd, wholeDot, fdFieldFor } from "./zplHelpers";

export type { RichAlign, RichRun };

export interface RichTextProps {
  runs: RichRun[];
  fontHeight: number;
  fontWidth: number;
  rotation: "N" | "R" | "I" | "B";
  align?: RichAlign;
  lineSpacing?: number;
  blockWidth?: number;
  reverse?: boolean;
  /** Canvas / raster-only base ink colour. */
  color?: string;
}

export const RICH_TEXT_ALIGN_VALUES: readonly RichAlign[] = ["L", "C", "R", "J", "D"];

export const RICH_TEXT_PROP_SPECS: PropSpecs<RichTextProps> = {
  runs: { type: "array" },
  fontHeight: { type: "number", scale: "dots" },
  fontWidth: { type: "number", scale: "dotsMin0" },
  rotation: { type: "string", values: ["N", "R", "I", "B"] },
  align: { type: "string", values: RICH_TEXT_ALIGN_VALUES },
  lineSpacing: { type: "number", scale: "dots" },
  blockWidth: { type: "number", scale: "dots" },
  reverse: { type: "boolean" },
  color: { type: "string" },
};

let runSeq = 0;
export function makeRunId(): string {
  runSeq += 1;
  return `run_${Date.now().toString(36)}_${runSeq}`;
}

export const richText: ObjectTypeCore<RichTextProps> = {
  label: "Rich Text",
  icon: "RT",
  zplCmd: "^A",
  group: "text",
  bindable: false,
  propSpecs: RICH_TEXT_PROP_SPECS,
  defaultProps: {
    runs: [{ id: "run_seed", text: "Rich text", bold: false }],
    fontHeight: 30,
    fontWidth: 0,
    rotation: "N",
    align: "L",
  },
  defaultSize: { width: 220, height: 40 },
  toZPL: (obj, ctx) => {
    const p = obj.props;
    const measure = (
      text: string,
      style: { fontHeight: number; fontWidth: number; fontId?: string },
    ): number => blockLineWidthDots(text, style.fontHeight, style.fontWidth, style.fontId);
    const layout = layoutRichText(
      p.runs,
      {
        fontHeight: p.fontHeight,
        fontWidth: p.fontWidth,
        rotation: p.rotation,
        align: p.align,
        lineSpacing: p.lineSpacing,
        blockWidth: p.blockWidth,
      },
      measure,
    );
    const fr = p.reverse ? "^FR" : "";
    const fields = layout.lines.flatMap((line) =>
      line.segments.flatMap((seg) => {
        const anchor = `^FO${wholeDot(obj.x + seg.x)},${wholeDot(obj.y + line.y + seg.yOffset)}`;
        const fontCmd = resolveFontCmd(
          {
            rotation: p.rotation,
            fontHeight: seg.fontHeight,
            fontWidth: seg.fontWidth,
            fontId: seg.fontId,
          },
          ctx,
        );
        const fd = fdFieldFor(seg.text, ctx);
        const textField = [anchor, fr, fontCmd, fd].filter(Boolean).join("");
        if (!seg.underline) return [textField];
        const width = Math.max(1, wholeDot(measure(seg.text, seg)));
        const underlineY = wholeDot(obj.y + line.y + seg.yOffset + seg.fontHeight + 1);
        const lineField = `^FO${wholeDot(obj.x + seg.x)},${underlineY}${fr}^GB${width},1,1^FS`;
        return [textField, lineField];
      }),
    );
    return fields.join("");
  },
};
