import { BLOCK_JUSTIFY_VALUES, type BlockJustify } from '../lib/zebraTextLayout';
import type { PropSpecs } from '../types/propSpec';
import { ROTATION_SPEC } from './rotation';
import { TEXT_MODES } from './textMode';
import type { ObjectTypeCore } from "../types/ObjectType";
import { textFieldPos, fdFieldFor, resolveFontCmd, wholeDot } from "./zplHelpers";
import { effectiveScale } from "./transformHelpers";
import { encodeFbContent } from "../lib/fbContent";
import { encodeTbContent } from "../lib/tbContent";
import { serialFieldData, serialSeed, type SerialMode } from "./serialField";
import { deriveBlockTextPatch } from "../lib/textBlock";
import {
  blockLineStepDots,
  blockLineWidthDots,
  isBlockTooNarrow,
  wrapBlockLines,
  tbStackHeightDots,
  type ZplRotation,
} from "../lib/zebraTextLayout";

import { resolveTextMode, type TextMode } from "./textMode";
import { resolveDeviceFontId } from "../lib/customFonts";
import {
  TEXT_VALIGNS,
  stackShiftDots,
  textFrameRectDots,
  textVAlignShiftDots,
  type TextBoxColor,
  type TextBoxFrame,
  type TextVAlign,
} from "../lib/textBoxLayout";
import { applyLineBreakChar, resolveTextOverflow, TEXT_OVERFLOW_STRATEGIES, type TextOverflowStrategy } from '../lib/textOverflow';

export { resolveTextMode, type TextMode };
export type { TextBoxFrame, TextBoxColor, TextVAlign };

/** Whether the field's content may contain line breaks. Only text in a block
 *  mode (^FB/^TB) wraps to multiple lines; plain text (^A) and every barcode
 *  field is single-line, so the content editor must reject Enter there. */
export function fieldIsMultiline(obj: { type: string; props?: unknown }): boolean {
  if (obj.type !== "text") return false;
  return resolveTextMode(obj.props as Pick<TextProps, "textMode" | "blockWidth" | "serial">) !== "normal";
}

/** Primary command the text emits in its current mode: plain `^A`, field-block
 *  `^FB`, or text-block `^TB`. Drives the properties header command badge. */
export function textZplCmd(p: Pick<TextProps, "textMode" | "blockWidth" | "serial">): "^A" | "^FB" | "^TB" {
  const mode = resolveTextMode(p);
  return mode === "fb" ? "^FB" : mode === "tb" ? "^TB" : "^A";
}

/** Largest font that keeps every hard line inside `blockWidth`, shrinking both
 *  axes proportionally when the field is condensed (`fontWidth` set). Returns
 *  null without a block width, or when even the 4-dot minimum overflows — the
 *  caller keeps the current size rather than printing an unreadable block.
 *
 *  A one-shot fit (the panel writes the result into the object), so canvas,
 *  emit and preflight keep reading ordinary `fontHeight`/`fontWidth` props and
 *  can never disagree about a computed size. */
export function fitFontToBlock(
  p: Pick<TextProps, "content" | "fontHeight" | "fontWidth" | "blockWidth">,
  deviceFontId?: string,
): { fontHeight: number; fontWidth: number } | null {
  const blockWidth = p.blockWidth ?? 0;
  if (blockWidth <= 0) return null;
  const condensed = (p.fontWidth ?? 0) > 0;
  const ratio = condensed ? (p.fontWidth ?? 0) / Math.max(1, p.fontHeight) : 1;
  const widthAt = (height: number): number => (condensed ? Math.max(1, Math.round(height * ratio)) : 0);
  const lines = (p.content ?? "").split("\n");
  const fits = (height: number): boolean => {
    const width = widthAt(height);
    if (isBlockTooNarrow(blockWidth, height, width, deviceFontId)) return false;
    return lines.every((line) => blockLineWidthDots(line, height, width, deviceFontId) <= blockWidth);
  };
  const current = Math.max(4, Math.round(p.fontHeight));
  if (fits(current)) return { fontHeight: current, fontWidth: widthAt(current) };
  let lo = 4;
  let hi = current;
  let best = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best > 0 ? { fontHeight: best, fontWidth: widthAt(best) } : null;
}

export const FP_DIRECTIONS = ['H', 'V', 'R'] as const;

export interface TextProps {
  content: string;
  fontHeight: number;
  fontWidth: number;
  rotation: ZplRotation;
  reverse?: boolean;
  /** Canvas / raster-only weight. ZPL has no bold command, so this never
   *  reaches the printer stream; the rasterised label (TSPL, PDF, inkjet)
   *  carries it, and the canvas measures with the bold face so the box matches. */
  bold?: boolean;
  /** Canvas / raster-only ink colour (`#rrggbb`). ZPL prints monochrome, so this
   *  is for the on-screen look and the inkjet raster; a label printer binarises
   *  it. `reverse` still wins and paints white. */
  color?: string;
  /** Stored only for 'tb' (the one mode blockWidth can't disambiguate from
   *  ^FB). See `resolveTextMode`. */
  textMode?: TextMode;
  /** The `DEVICE:NAME.EXT` operand of a direct `^A@` reference, device included where the
   *  stream named one. `fontId` wins at emit. */
  printerFontName?: string;
  /** Single-character font identifier ([0-9A-Z]) referencing a built-in
   *  Zebra font (0, A-H) or a ^CW alias registered on the label. Emits
   *  the short `^A{id}{rot},{h},{w}` form. Mutually exclusive with
   *  `printerFontName`. */
  fontId?: string;
  /** ^FB field block properties */
  blockWidth?: number;
  /** #67 Custom line-break delimiter for ^FB (e.g. "|" or ";"); converted to hard LF before wrapping. */
  lineBreakChar?: string;
  /** #66 Overflow strategy when content wraps past blockLines: firmware clip (default), ellipsis, or font shrink. */
  overflowStrategy?: TextOverflowStrategy;
  blockLines?: number;
  blockLineSpacing?: number;
  blockJustify?: BlockJustify;
  /** ^FB hanging indent (dots) applied to lines 2+. Spec range 0..9999,
   *  negatives are clamped to 0 to match Labelary's observed behavior. */
  blockHangingIndent?: number;
  /** ^TB block height in dots; the rendered text is clipped at this height
   *  (Labelary truncates mid-glyph). tb-mode only. */
  blockHeight?: number;
  /** Extra dots inserted after a blank (paragraph-gap) row. On the canvas the
   *  blank row pushes the next paragraph down by this amount; at emit the
   *  ^FB block is split into one field per paragraph so the printer matches.
   *  Unset/0 keeps the single-field emit. */
  blockParaSpacing?: number;
  /** Vertical alignment of the text inside its block box: T (top, default),
   *  M (middle), B (bottom). Implemented as a stacking-axis anchor shift so
   *  the block keeps its size and the text moves inside it. */
  valign?: TextVAlign;
  /** Optional frame / background / padding around the text footprint. */
  textBox?: TextBoxFrame;
  /** ^FP field-direction modifier. 'H' = horizontal advance (default,
   *  omitted on emit), 'V' = stack glyphs along the field's
   *  perpendicular axis, 'R' = reverse glyph order (RTL languages). */
  fpDirection?: (typeof FP_DIRECTIONS)[number];
  /** ^FP inter-character gap in dots, added on top of the font's
   *  natural advance. Omitted on emit when 0. */
  fpCharGap?: number;
  /** Per-field firmware counter (^SN/^SF). When set, the field is a serial
   *  counter: `content` is the seed value, emitted via the serial command
   *  instead of a plain/variable ^FD. While active it suppresses block/reverse/^FP
   *  at emit and render (`resolveTextMode` returns 'normal'); those props lie
   *  dormant and return when serial is turned off, so the switch is reversible. */
  serial?: SerialMode;
  /** Template snapshot from before serial mode replaced `content` with the
   *  seed; consumed by the serial-off restore. Never emitted. */
  preSerialContent?: string;
}

export const TEXT_PROP_SPECS: PropSpecs<TextProps> = {
  content: { type: 'string' },
  fontHeight: { type: 'number', scale: 'dots' },
  fontWidth: { type: 'number', scale: 'dotsMin0' },
  rotation: ROTATION_SPEC,
  reverse: { type: 'boolean' },
  bold: { type: 'boolean' },
  color: { type: 'string' },
  textMode: { type: 'string', values: TEXT_MODES },
  printerFontName: { type: 'string' },
  fontId: { type: 'string' },
  blockWidth: { type: 'number', scale: 'dots' },
  lineBreakChar: { type: 'string' },
  overflowStrategy: { type: 'string', values: TEXT_OVERFLOW_STRATEGIES },
  blockLines: { type: 'number', scale: 'never' },
  blockLineSpacing: { type: 'number', scale: 'dotsSigned' },
  blockJustify: { type: 'string', values: BLOCK_JUSTIFY_VALUES },
  blockHangingIndent: { type: 'number', scale: 'dotsMin0' },
  blockHeight: { type: 'number', scale: 'dots' },
  blockParaSpacing: { type: 'number', scale: 'dotsMin0' },
  valign: { type: 'string', values: TEXT_VALIGNS },
  textBox: { type: 'object' },
  fpDirection: { type: 'string', values: FP_DIRECTIONS },
  fpCharGap: { type: 'number', scale: 'dotsMin0' },
  serial: { type: 'object' },
  preSerialContent: { type: 'string' },
};

const serialSeedOf = (p: TextProps): string | undefined => (p.serial ? serialSeed(p.content) : undefined);

export const text: ObjectTypeCore<TextProps> = {
  label: "Text",
  icon: "T",
  zplCmd: "^A",
  zplCmdFor: (obj) => textZplCmd(obj.props),
  group: "text" as const,
  bindable: true,
  serialisable: true,
  serialSeedOf,
  // Per-row seam the CSV batch override reads: a single-bound block field's
  // row values need the block escaping re-applied (^TB `<`, ^FB `\`), exactly
  // like a barcode's fdContent. toZPL does NOT route this through fdFieldFor's
  // transform param: its template payload is pre-encoded and would double-encode.
  fdTransform: (obj) => {
    const mode = resolveTextMode(obj.props);
    return mode === "fb" ? encodeFbContent : mode === "tb" ? encodeTbContent : undefined;
  },
  propSpecs: TEXT_PROP_SPECS,
  defaultProps: {
    content: '',
    fontHeight: 30,
    fontWidth: 0,
    rotation: "N",
  },
  defaultSize: { width: 200, height: 40 },
  // Block modes (^FB/^TB) silently lose data two ways: a block narrower than one
  // glyph cell prints nothing (error), and content that wraps past the line cap
  // (^FB) or block height (^TB) is clipped (overset warning). Mirrors the wrap
  // the panel/canvas already use (Font-0 metrics), so the badge matches them.
  preflight: (obj, ctx) => {
    const p = obj.props;
    const mode = resolveTextMode(p);
    if (mode === "normal") return [];
    const deviceFontId = resolveDeviceFontId(p.fontId, p.printerFontName, ctx.label);
    const lineWidth = (line: string) =>
      blockLineWidthDots(line, p.fontHeight, p.fontWidth ?? 0, deviceFontId);
    if (isBlockTooNarrow(p.blockWidth ?? 0, p.fontHeight, p.fontWidth ?? 0, deviceFontId)) {
      return [{ kind: "blockTooNarrow" }];
    }
    // ^FB honours newlines as hard breaks; ^TB collapses them to spaces (mirrors
    // encodeTbContent), so wrap the collapsed form there to avoid false overset.
    const content = mode === "tb" ? (p.content ?? "").replace(/\n/g, " ") : applyLineBreakChar(p.content ?? "", p.lineBreakChar);
    const lines = wrapBlockLines(content, p.blockWidth ?? 0, lineWidth);
    const tbHeight = (p.blockHeight ?? 0) > 0
      ? tbStackHeightDots(lines.length, p.fontHeight, deviceFontId)
      : 0;
    const overset =
      mode === "fb"
        ? lines.length > (p.blockLines ?? 1)
        : (p.blockHeight ?? 0) > 0 && tbHeight > (p.blockHeight ?? 0);
    if (mode === "fb" && (p.overflowStrategy === "ellipsis" || p.overflowStrategy === "shrink")) return [];
    return overset ? [{ kind: "textOverset" }] : [];
  },
  // Rectangle resize: corner drag updates fontHeight from sy and
  // fontWidth from sx independently. fontWidth=0 in storage is the
  // Zebra default meaning "match height"; in that case the effective
  // pre-resize width equals fontHeight, so we scale that derived value
  // by sx and persist the result. `effectiveScale` flips sx/sy for R/B
  // rotations so the user's screen-vertical drag stays attached to
  // fontHeight regardless of how Konva orients the glyphs.
  // Canonical un-emit shape so round-trips stay diff-free.
  normalizeChanges: (_obj, changes, ctx) => {
    const nextProps = changes.props as Partial<TextProps> | undefined;
    if (!nextProps) return changes;
    let patched = nextProps;
    if (patched.fpDirection === "H") patched = { ...patched, fpDirection: undefined };
    if (patched.fpCharGap === 0) patched = { ...patched, fpCharGap: undefined };
    // Hard line breaks added to a ^FB block must grow its maxLines cap, else the
    // extra lines clip. Central here so every content edit path (inline field,
    // Variable-Builder modal) gets it, not just the old panel handler.
    if (typeof patched.content === "string" && !patched.serial && !_obj.props.serial) {
      const merged = { ..._obj.props, ...patched };
      if (resolveTextMode(merged) === "fb") {
        const grown = deriveBlockTextPatch(
          applyLineBreakChar(patched.content, merged.lineBreakChar),
          { blockWidth: merged.blockWidth, blockLines: merged.blockLines },
          merged.fontHeight,
          merged.fontWidth,
          resolveDeviceFontId(merged.fontId, merged.printerFontName, ctx?.label ?? {}),
        );
        // Take every field the patch changes (the import-shape activation
        // backfills width/spacing/justify too, not just the line cap).
        const { content: _grownContent, ...grownRest } = grown;
        const changedEntries = Object.entries(grownRest).filter(
          ([k, v]) => (merged as Record<string, unknown>)[k] !== v,
        );
        if (changedEntries.length > 0) {
          patched = { ...patched, ...Object.fromEntries(changedEntries) };
        }
      }
    }
    return patched === nextProps ? changes : { ...changes, props: patched };
  },

  commitTransform: (obj, ctx) => {
    const oldH = obj.props.fontHeight;
    const oldW = obj.props.fontWidth > 0 ? obj.props.fontWidth : oldH;
    const mode = resolveTextMode(obj.props);
    const { esx, esy } = effectiveScale(obj.props.rotation, ctx);
    // Frame mode (^FB/^TB blocks, default): the box is the wrap frame, so X
    // grows blockWidth (reflow); Y grows the line cap (^FB) or the clip height
    // (^TB). Glyph mode (and plain text): X/Y stretch the font. The canvas
    // picks the mode from the toggle, with Alt as a per-drag override.
    const frameMode = mode !== "normal" && ctx.resizeMode !== "glyph";
    if (frameMode) {
      const oldBW = obj.props.blockWidth ?? 1;
      const blockWidth = Math.max(1, ctx.snap(Math.round(oldBW * esx)));
      if (mode === "tb") {
        const oldBH = obj.props.blockHeight ?? oldH;
        return { blockWidth, blockHeight: Math.max(1, ctx.snap(Math.round(oldBH * esy))) };
      }
      const oldLines = obj.props.blockLines ?? 1;
      return { blockWidth, blockLines: Math.max(1, Math.round(oldLines * esy)) };
    }
    return {
      fontHeight: Math.max(1, ctx.snap(Math.round(oldH * esy))),
      fontWidth: Math.max(1, ctx.snap(Math.round(oldW * esx))),
    };
  },

  toZPL: (obj, ctx) => {
    const p = obj.props;
    // Serial mode: plain ^A field whose ^FD is wrapped by ^SN/^SF. No block,
    // reverse, ^FP or variable binding (those are cleared on switch).
    const seed = serialSeedOf(p);
    if (seed !== undefined && p.serial) {
      return `${textFieldPos(obj, ctx?.label, ctx?.variables)}${resolveFontCmd(p, ctx)}${serialFieldData(seed, p.serial)}`;
    }
    const mode = resolveTextMode(p);
    const fontCmd = resolveFontCmd(p, ctx);
    const deviceFontId = resolveDeviceFontId(p.fontId, p.printerFontName, ctx?.label ?? {});
    // Frame padding and vertical alignment translate the whole field along
    // display axes; the frame itself stays on the unpadded block box.
    const frame = p.textBox;
    const pad = frame ? Math.max(0, Math.round(frame.padding ?? 0)) : 0;
    const va = textVAlignShiftDots(p, deviceFontId);
    const shiftX = pad + va.dx;
    const shiftY = pad + va.dy;
    const moved = shiftX !== 0 || shiftY !== 0 ? { ...obj, x: obj.x + shiftX, y: obj.y + shiftY } : obj;
    // ^FB uses `\&` line-breaks + soft hyphens; ^TB has neither and instead
    // escapes `<` as `<<>` (verified via Labelary). Literal `content` is
    // pre-encoded here (before fdFieldFor substitutes ^FE/^FC markers, which
    // must not be re-encoded); the bound-variable default is encoded inside
    // fdFieldFor via `encodeDefault`. Each encoder is symmetric with the
    // matching parser decoder, so payloads round-trip.
    let blockCmd = "";
    let effFontCmd = fontCmd;
    let effFontHeight = p.fontHeight;
    let effParaContent = applyLineBreakChar(p.content ?? "", p.lineBreakChar);
    let content = p.content;
    let encodeDefault: (s: string) => string = (s) => s;
    if (mode === "fb") {
      blockCmd = `^FB${p.blockWidth ?? 0},${p.blockLines ?? 1},${p.blockLineSpacing ?? 0},${p.blockJustify ?? "L"},${p.blockHangingIndent ?? 0}`;
      const ov = resolveTextOverflow({
        content: effParaContent,
        blockWidth: p.blockWidth ?? 0,
        maxLines: p.blockLines ?? 1,
        fontHeight: p.fontHeight,
        fontWidth: p.fontWidth ?? 0,
        fontId: deviceFontId,
        strategy: p.overflowStrategy,
      });
      content = encodeFbContent(ov.content);
      effParaContent = ov.content;
      if (ov.fontHeight !== p.fontHeight) {
        effFontHeight = ov.fontHeight;
        effFontCmd = resolveFontCmd({ ...p, fontHeight: ov.fontHeight }, ctx);
      }
      encodeDefault = encodeFbContent;
    } else if (mode === "tb") {
      blockCmd = `^TB${p.rotation},${p.blockWidth ?? 0},${p.blockHeight ?? 0}`;
      content = encodeTbContent(p.content);
      encodeDefault = encodeTbContent;
    }
    // Always emit the gap so the round-trip is unambiguous.
    const fpDir = p.fpDirection ?? "H";
    const fpGap = p.fpCharGap ?? 0;
    const fpCmd = fpDir !== "H" || fpGap > 0 ? `^FP${fpDir},${fpGap}` : "";
    // ^FR is the spec-true reverse: it knocks the glyph ink out of whatever is
    // already drawn (e.g. a black ^GB placed behind the text), so we emit it as
    // a bare field flag and never synthesize a background box. The field's
    // position type and any separately-authored box round-trip unchanged.
    const frCmd = p.reverse ? "^FR" : "";
    const frameZpl = frame ? textFrameZpl(obj, p, deviceFontId) : "";
    // Paragraph spacing: ^FB has no paragraph pitch, so a block whose content
    // separates paragraphs with blank rows and sets blockParaSpacing > 0 is
    // emitted as one ^FB field per paragraph, each anchored at its stacked
    // offset — canvas (fbRows) uses the same arithmetic.
    if (mode === "fb" && (p.blockParaSpacing ?? 0) > 0) {
      const paras = splitFbParagraphs(effParaContent);
      if (paras.length > 1) {
        const measure = (line: string) =>
          blockLineWidthDots(line, effFontHeight, p.fontWidth ?? 0, deviceFontId);
        const step = blockLineStepDots(effFontHeight, p.blockLineSpacing ?? 0, deviceFontId);
        const gap = Math.max(0, p.blockParaSpacing ?? 0);
        let offset = 0;
        const out: string[] = [];
        for (const para of paras) {
          const v = stackShiftDots(p.rotation, Math.round(offset));
          const anchor = textFieldPos({ ...moved, x: moved.x + v.dx, y: moved.y + v.dy }, ctx?.label, ctx?.variables);
          const fd = fdFieldFor(encodeFbContent(para), ctx, undefined, encodeFbContent);
          out.push([anchor, fpCmd, effFontCmd, blockCmd, frCmd, fd].filter(Boolean).join(""));
          const rows = wrapBlockLines(para, p.blockWidth ?? 0, measure).length;
          // Mirrors fbRows(): a paragraph takes `rows` line steps, then the
          // blank separator row (one more step) plus blockParaSpacing.
          offset += (Math.max(1, rows) + 1) * step + gap;
        }
        return frameZpl + out.join("");
      }
    }
    const anchor = textFieldPos(moved, ctx?.label, ctx?.variables);
    const fd = fdFieldFor(content, ctx, undefined, encodeDefault);
    return [frameZpl, anchor, fpCmd, effFontCmd, blockCmd, frCmd, fd].filter(Boolean).join("");
  },
};

/** Split ^FB content on blank (whitespace-only) rows into paragraph strings.
 *  Single newlines inside a paragraph stay hard line breaks. */
export function splitFbParagraphs(content: string): string[] {
  const lines = content.split("\n");
  const paras: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.length > 0) {
      paras.push(cur.join("\n"));
      cur = [];
    }
  };
  for (const line of lines) {
    if (line.trim() === "") flush();
    else cur.push(line);
  }
  flush();
  return paras;
}

/** ^GB frame / fill field for a text object's `textBox`; empty when the frame
 *  is disabled or has neither border nor fill. */
function textFrameZpl(
  obj: { x: number; y: number },
  p: TextProps,
  deviceFontId?: string,
): string {
  const frame = p.textBox;
  if (!frame) return "";
  const rect = textFrameRectDots(p, deviceFontId);
  if (!rect) return "";
  const w = Math.max(1, wholeDot(rect.width));
  const h = Math.max(1, wholeDot(rect.height));
  const border = Math.max(0, Math.round(frame.border ?? 0));
  // ^GB fills solid once thickness reaches the smaller side.
  const t = frame.fill ? Math.max(border, Math.min(w, h)) : border;
  if (t <= 0) return "";
  const rounding = Math.max(0, Math.min(8, Math.round(frame.rounding ?? 0)));
  const color = frame.color === "W" ? "W" : "B";
  return `^FO${wholeDot(obj.x + rect.x)},${wholeDot(obj.y + rect.y)}^GB${w},${h},${t},${color},${rounding}^FS`;
}
