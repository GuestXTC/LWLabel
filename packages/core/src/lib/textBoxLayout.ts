/**
 * Text-box typography helpers shared by ZPL emit, canvas rendering and
 * preflight so a framed / vertically aligned / paragraph-spaced text object
 * lays out identically everywhere.
 *
 * All geometry is in dots (the ZPL model unit) and in display coordinates
 * relative to the object's anchor (obj.x / obj.y), rotation included — the
 * same convention `blockBoundsDots` / `tbBoundsDots` / `rotatedLineOffset`
 * already use.
 *
 * Everything is opt-in: with no `textBox`, `valign` or `blockParaSpacing`
 * the helpers return widths/heights that match the historical behaviour, so
 * existing designs emit byte-for-byte identical ZPL.
 */
import { effectiveFontHeightDots } from "./labelGeometry/deviceFonts";
import {
  blockBoundsDots,
  blockLineStartDots,
  blockLineStepDots,
  blockLineWidthDots,
  blockStackHeightDots,
  rotatedLineOffset,
  tbBoundsDots,
  tbStackHeightDots,
  wrapBlockLines,
} from "./zebraTextLayout";
import { resolveTextMode, type TextMode } from "../registry/textMode";
import type { ZplRotation } from "../registry/rotation";

export type TextVAlign = "T" | "M" | "B";
export type TextBoxColor = "B" | "W";
export const TEXT_VALIGNS: readonly TextVAlign[] = ["T", "M", "B"];
export const TEXT_BOX_COLORS: readonly TextBoxColor[] = ["B", "W"];

/** Border / background / padding drawn around a text object. */
export interface TextBoxFrame {
  /** Inner padding between the text footprint and the frame, dots (all sides). */
  padding: number;
  /** Border thickness in dots; 0 draws no border (fill-only background). */
  border: number;
  /** ^GB corner rounding 0..8. */
  rounding: number;
  /** Solid background in `color` (use with `reverse` for white-on-black). */
  fill: boolean;
  /** B = black, W = white (both border and fill). */
  color: TextBoxColor;
  /** Frame hugs the actual wrapped lines instead of the fixed block box. */
  autoSize?: boolean;
}

/** The slice of TextProps the box layout needs (keeps this module free of a
 *  runtime import cycle with the registry). */
export interface TextBoxPropsLike {
  content: string;
  fontHeight: number;
  fontWidth: number;
  rotation: ZplRotation;
  textMode?: TextMode;
  serial?: object;
  blockWidth?: number;
  blockLines?: number;
  blockLineSpacing?: number;
  blockHeight?: number;
  blockParaSpacing?: number;
  textBox?: TextBoxFrame;
  valign?: TextVAlign;
}

export interface RectDots {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ZERO_SHIFT = { dx: 0, dy: 0 };

const lineMeasure =
  (p: Pick<TextBoxPropsLike, "fontHeight" | "fontWidth">, deviceFontId?: string) =>
  (line: string) =>
    blockLineWidthDots(line, p.fontHeight, p.fontWidth ?? 0, deviceFontId);

/** One laid-out ^FB row: its text plus the dot offset of its top edge from
 *  the block top. A blank row acts as a paragraph gap: the row AFTER it is
 *  pushed down by `blockParaSpacing` dots. */
export interface FbRow {
  text: string;
  /** Vertical offset in dots from the block's first baseline row. */
  offsetDots: number;
}

export function fbRows(
  p: Pick<TextBoxPropsLike, "content" | "fontHeight" | "fontWidth" | "blockWidth" | "blockLineSpacing" | "blockParaSpacing">,
  deviceFontId?: string,
): FbRow[] {
  const lines = wrapBlockLines(p.content ?? "", p.blockWidth ?? 0, lineMeasure(p, deviceFontId));
  const step = blockLineStepDots(p.fontHeight, p.blockLineSpacing ?? 0, deviceFontId);
  const para = Math.max(0, p.blockParaSpacing ?? 0);
  const rows: FbRow[] = [];
  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) offset += step + ((lines[i - 1] ?? "").trim() === "" ? para : 0);
    rows.push({ text: lines[i] ?? "", offsetDots: offset });
  }
  return rows;
}

/** Display-space stacking offset (dx, dy) for N dots along the block's line
 *  stacking axis, rotation aware. */
export function stackShiftDots(rotation: ZplRotation, dots: number): { dx: number; dy: number } {
  if (dots === 0) return ZERO_SHIFT;
  const v = blockLineStartDots(1, rotation, 0, dots);
  return { dx: v.x, dy: v.y };
}

/** Vertical alignment shift of the text inside its block box (fb: blockLines
 *  rows, tb: blockHeight clip). 'T' or unset = no shift. */
export function textVAlignShiftDots(p: TextBoxPropsLike, deviceFontId?: string): { dx: number; dy: number } {
  const valign = p.valign;
  if (!valign || valign === "T") return ZERO_SHIFT;
  const mode = resolveTextMode(p);
  if (mode === "normal") return ZERO_SHIFT;
  const frac = valign === "M" ? 0.5 : 1;
  let shift: number;
  if (mode === "fb") {
    const cap = Math.max(1, p.blockLines ?? 1);
    const rows = fbRows(p, deviceFontId);
    const used = Math.min(rows.length, cap);
    const last = rows[Math.max(0, used - 1)];
    const contentH = (last?.offsetDots ?? 0) + effectiveFontHeightDots(deviceFontId, p.fontHeight);
    const boxH = blockStackHeightDots(cap, p.fontHeight, p.blockLineSpacing ?? 0, deviceFontId);
    shift = Math.max(0, boxH - contentH) * frac;
  } else {
    const text = (p.content ?? "").replace(/\n/g, " ");
    const lines = wrapBlockLines(text, p.blockWidth ?? 0, lineMeasure(p, deviceFontId)).length;
    const contentH = tbStackHeightDots(lines, p.fontHeight, deviceFontId);
    const boxH = p.blockHeight ?? 0;
    shift = Math.max(0, boxH - contentH) * frac;
  }
  return stackShiftDots(p.rotation, Math.round(shift));
}

/** Unpadded text footprint in display coords relative to the object anchor
 *  (rotation included). Used by the frame geometry and by callers that need
 *  the actual used lines. */
export function textFootprintDots(
  p: TextBoxPropsLike,
  deviceFontId?: string,
): { bounds: RectDots; lines: number; mode: TextMode } {
  const mode = resolveTextMode(p);
  const rotation = p.rotation ?? "N";
  if (mode === "normal") {
    const content = (p.content ?? "").replace(/\n/g, " ");
    const w = blockLineWidthDots(content, p.fontHeight, p.fontWidth ?? 0, deviceFontId);
    const h = effectiveFontHeightDots(deviceFontId, p.fontHeight);
    const off = rotatedLineOffset(rotation, w, h);
    return { bounds: { x: off.x, y: off.y, width: w, height: h }, lines: 1, mode };
  }
  if (mode === "tb") {
    const text = (p.content ?? "").replace(/\n/g, " ");
    const lines = wrapBlockLines(text, p.blockWidth ?? 0, lineMeasure(p, deviceFontId)).length;
    const usedH = p.textBox?.autoSize
      ? Math.min(p.blockHeight ?? p.fontHeight, Math.max(1, tbStackHeightDots(lines, p.fontHeight, deviceFontId)))
      : (p.blockHeight ?? p.fontHeight);
    const b = tbBoundsDots(p.blockWidth ?? 0, usedH, rotation);
    return { bounds: b, lines, mode };
  }
  const rows = fbRows(p, deviceFontId);
  const cap = Math.max(1, p.blockLines ?? 1);
  const usedLines = p.textBox?.autoSize ? Math.max(1, Math.min(cap, rows.length)) : cap;
  const b = blockBoundsDots({
    blockWidthDots: p.blockWidth ?? 0,
    blockLines: usedLines,
    blockLineSpacing: p.blockLineSpacing ?? 0,
    fontHeight: p.fontHeight,
    rotation,
    deviceFontId,
  });
  return { bounds: b, lines: rows.length, mode };
}

/** Padded frame rectangle (display coords relative to the object anchor) or
 *  null when the text object has no frame configured. */
export function textFrameRectDots(p: TextBoxPropsLike, deviceFontId?: string): RectDots | null {
  const frame = p.textBox;
  if (!frame) return null;
  if (!frame.fill && (frame.border ?? 0) <= 0) return null;
  const { bounds } = textFootprintDots(p, deviceFontId);
  const pad = Math.max(0, frame.padding ?? 0);
  return {
    x: bounds.x - pad,
    y: bounds.y - pad,
    width: Math.max(1, bounds.width + 2 * pad),
    height: Math.max(1, bounds.height + 2 * pad),
  };
}