import type { ZplRotation } from "../registry/rotation";

/** A styled run as authored. Every field except `text`/`id` is optional and
 *  falls back to the object's base style. */
export interface RichRun {
  id: string;
  text: string;
  bold?: boolean;
  /** Slanted (italic / oblique) face — canvas & raster only; ZPL has no
   *  italic command, so the print stream uses the upright printer font. */
  italic?: boolean;
  /** Override the base font height for this run only. */
  fontHeight?: number;
  /** Override the base font id for this run only (^A{id} / ^CW alias). */
  fontId?: string;
  /** Canvas / raster-only ink colour for this run. */
  color?: string;
  /** Draw an underline below this run (canvas and ZPL ^GB). */
  underline?: boolean;
  /** Superscript / subscript: smaller glyphs shifted up or down on the line. */
  script?: "super" | "sub";
  /** Explicit baseline shift in dots (positive = down, negative = up).
   *  Overrides the shift the `script` mode would derive, so a chemical
   *  formula or footnote can be tuned to the dot. */
  baselineOffset?: number;
}

/** Horizontal alignment. J = justified (all lines but the last stretch their
 *  spaces to the wrap width); D = distributed (every line stretches, including
 *  the last). */
export type RichAlign = "L" | "C" | "R" | "J" | "D";

export interface RichBase {
  fontHeight: number;
  fontWidth: number;
  rotation: ZplRotation;
  align?: RichAlign;
  /** Extra dots stacked between lines. */
  lineSpacing?: number;
  /** Wrap frame in dots; 0 = no wrapping, hard breaks only. */
  blockWidth?: number;
}

/** Effective, fully-resolved style of one run (no inheritance left). */
interface ResolvedStyle {
  runId: string;
  bold: boolean;
  italic: boolean;
  fontHeight: number;
  fontWidth: number;
  fontId?: string;
  color?: string;
  underline: boolean;
  script?: "super" | "sub";
  baselineOffset?: number;
}

/** Script runs render at this fraction of their requested size. */
const SCRIPT_SCALE = 0.65;

/** Width callback the layout uses; injected so the engine stays pure and the
 *  tests can pin exact geometry with a stub. */
export type RichMeasure = (
  text: string,
  style: { fontHeight: number; fontWidth: number; fontId?: string },
) => number;

export interface RichSegment {
  runId: string;
  text: string;
  /** X offset relative to the object anchor, after alignment. */
  x: number;
  /** Vertical shift of this segment inside its line (super/subscript or an
   *  explicit baselineOffset). */
  yOffset: number;
  fontHeight: number;
  fontWidth: number;
  fontId?: string;
  bold: boolean;
  italic?: boolean;
  color?: string;
  underline?: boolean;
  script?: "super" | "sub";
}

export interface RichLine {
  /** Y offset relative to the object anchor. */
  y: number;
  height: number;
  width: number;
  segments: RichSegment[];
}

export interface RichLayout {
  width: number;
  height: number;
  lines: RichLine[];
}

interface Atom {
  ch: string;
  style: ResolvedStyle;
  /** Hard line-break marker (ch === "\n"); wrapIntoLines terminates the line
   *  here. Kept as an atom (not a side index set) so consecutive breaks and
   *  trailing breaks each get their own empty row and the first glyph after a
   *  break is never skipped. */
  br?: boolean;
}

/** Resolve each run's inherited style and expand it into per-character atoms,
 *  turning hard line breaks into break-marker atoms. */
function expandRuns(runs: readonly RichRun[], base: RichBase): Atom[] {
  const atoms: Atom[] = [];
  for (const run of runs) {
    const requestedHeight = run.fontHeight && run.fontHeight > 0 ? run.fontHeight : base.fontHeight;
    const fontHeight = run.script
      ? Math.max(1, Math.round(requestedHeight * SCRIPT_SCALE))
      : requestedHeight;
    const style: ResolvedStyle = {
      runId: run.id,
      bold: run.bold ?? false,
      italic: run.italic === true,
      fontHeight,
      // A proportional run (base width 0) stays proportional; a condensed base
      // width is carried through and scaled by the size ratio.
      fontWidth:
        base.fontWidth > 0
          ? Math.max(1, Math.round(base.fontWidth * (fontHeight / base.fontHeight)))
          : 0,
      fontId: run.fontId,
      color: run.color,
      underline: run.underline === true,
      script: run.script,
      baselineOffset:
        typeof run.baselineOffset === "number" && Number.isFinite(run.baselineOffset)
          ? run.baselineOffset
          : undefined,
    };
    for (const ch of run.text) {
      if (ch === "\n") {
        atoms.push({ ch, style, br: true });
        continue;
      }
      atoms.push({ ch, style });
    }
  }
  return atoms;
}

/** Greedily wrap atoms into lines at hard breaks and the block width. */
function wrapIntoLines(
  atoms: readonly Atom[],
  blockWidth: number,
  measure: RichMeasure,
): Atom[][] {
  const lines: Atom[][] = [];
  let current: Atom[] = [];
  const lineWidth = (line: Atom[]): number => {
    let total = 0;
    let i = 0;
    while (i < line.length) {
      let j = i;
      while (j + 1 < line.length && line[j + 1]?.style === line[i]?.style) j += 1;
      const style = line[i]?.style;
      const text = line.slice(i, j + 1).map((a) => a.ch).join("");
      total += style ? measure(text, style) : 0;
      i = j + 1;
    }
    return total;
  };
  for (const atom of atoms) {
    if (atom.br) {
      lines.push(current);
      current = [];
      continue;
    }
    if (blockWidth > 0 && current.length > 0) {
      const candidate = [...current, atom];
      if (lineWidth(candidate) > blockWidth) {
        // Drop a leading space that wraps to the start of the next line.
        lines.push(current);
        current = atom.ch === " " ? [] : [atom];
        continue;
      }
    }
    current.push(atom);
  }
  lines.push(current);
  // Empty input lays out zero lines; otherwise every pushed line stays,
  // including the empty rows produced by leading / consecutive / trailing
  // hard breaks (they occupy a row so the break is visible).
  return atoms.length === 0 ? [] : lines;
}

function segmentFromAtoms(
  runId: string,
  text: string,
  style: ResolvedStyle,
): RichSegment {
  return {
    runId,
    text,
    x: 0,
    yOffset: 0,
    fontHeight: style.fontHeight,
    fontWidth: style.fontWidth,
    fontId: style.fontId,
    bold: style.bold,
    italic: style.italic || undefined,
    color: style.color,
    underline: style.underline || undefined,
    script: style.script,
  };
}

/** Merge adjacent atoms of one style into segments. */
function mergeSegments(lineAtoms: readonly Atom[]): RichSegment[] {
  const segments: RichSegment[] = [];
  let i = 0;
  while (i < lineAtoms.length) {
    let j = i;
    while (j + 1 < lineAtoms.length && lineAtoms[j + 1]?.style === lineAtoms[i]?.style) j += 1;
    const styleAtom = lineAtoms[i];
    if (!styleAtom) break;
    const text = lineAtoms.slice(i, j + 1).map((a) => a.ch).join("");
    segments.push(segmentFromAtoms(styleAtom.style.runId, text, styleAtom.style));
    i = j + 1;
  }
  return segments;
}

/** Split segments at space boundaries so justification can widen the gaps. */
function splitAtSpaces(segments: readonly RichSegment[], styleOf: (seg: RichSegment) => ResolvedStyle): RichSegment[] {
  const out: RichSegment[] = [];
  for (const seg of segments) {
    const style = styleOf(seg);
    const parts = seg.text.match(/\s+|\S+/g) ?? [];
    for (const part of parts) out.push(segmentFromAtoms(seg.runId, part, style));
  }
  return out;
}

/** Split every segment into single-character segments (distributed alignment
 *  for scripts without spaces, e.g. CJK). */
function splitPerChar(segments: readonly RichSegment[], styleOf: (seg: RichSegment) => ResolvedStyle): RichSegment[] {
  const out: RichSegment[] = [];
  for (const seg of segments) {
    for (const ch of seg.text) out.push(segmentFromAtoms(seg.runId, ch, styleOf(seg)));
  }
  return out;
}

/** Lay out rich runs into positioned lines and segments. Pure: the same input
 *  always yields the same geometry. */
export function layoutRichText(
  runs: readonly RichRun[],
  base: RichBase,
  measure: RichMeasure,
): RichLayout {
  const atoms = expandRuns(runs, base);
  const blockWidth = base.blockWidth ?? 0;
  const atomLines = wrapIntoLines(atoms, blockWidth, measure);
  const align: RichAlign = base.align ?? "L";

  // Resolved style is atom-level; segments produced from atoms share it, so a
  // rebuild by segment fields is enough when justification splits them again.
  const styleFromSegment = (seg: RichSegment): ResolvedStyle => ({
    runId: seg.runId,
    bold: seg.bold,
    italic: seg.italic === true,
    fontHeight: seg.fontHeight,
    fontWidth: seg.fontWidth,
    fontId: seg.fontId,
    color: seg.color,
    underline: seg.underline === true,
    script: seg.script,
  });

  let y = 0;
  let layoutWidth = 0;
  const total = atomLines.length;
  const lines: RichLine[] = atomLines.map((lineAtoms, lineIndex) => {
    let segments = mergeSegments(lineAtoms);
    const height = lineAtoms.reduce((m, a) => Math.max(m, a.style.fontHeight), 0);
    // Subscript drops below the baseline, superscript rises above it. An
    // explicit run baselineOffset (dots) wins over the derived shift.
    const offsetByRun = new Map<string, number>();
    for (const a of lineAtoms) {
      if (a.style.baselineOffset !== undefined && !offsetByRun.has(a.style.runId)) {
        offsetByRun.set(a.style.runId, a.style.baselineOffset);
      }
    }
    for (const seg of segments) {
      const explicit = offsetByRun.get(seg.runId);
      seg.yOffset =
        explicit !== undefined
          ? explicit
          : seg.script === "super"
            ? -Math.round(height * 0.2)
            : seg.script === "sub"
              ? Math.round(height * 0.32)
              : 0;
    }
    const naturalWidth = segments.reduce((sum, seg) => sum + measure(seg.text, seg), 0);
    const isLast = lineIndex === total - 1;
    const wantsStretch =
      blockWidth > 0 &&
      naturalWidth > 0 &&
      (align === "D" || (align === "J" && !isLast));
    const extra = wantsStretch ? blockWidth - naturalWidth : 0;

    let width = naturalWidth;
    if (wantsStretch && extra > 0) {
      const hasSpaces = segments.some((seg) => /\s/.test(seg.text));
      if (hasSpaces) {
        segments = splitAtSpaces(segments, styleFromSegment);
        const spaceCount = segments.reduce((n, seg) => n + (seg.text.match(/ /g)?.length ?? 0), 0);
        const perSpace = spaceCount > 0 ? extra / spaceCount : 0;
        let cursor = 0;
        for (const seg of segments) {
          seg.x = cursor;
          cursor += measure(seg.text, seg) + perSpace * (seg.text.match(/ /g)?.length ?? 0);
        }
        width = cursor;
      } else if (align === "D" && lineAtoms.length > 1) {
        segments = splitPerChar(segments, styleFromSegment);
        const perChar = extra / Math.max(1, segments.length - 1);
        let cursor = 0;
        segments.forEach((seg, i) => {
          seg.x = cursor;
          cursor += measure(seg.text, seg) + (i < segments.length - 1 ? perChar : 0);
        });
        width = cursor;
      }
    }
    if (!wantsStretch || extra <= 0) {
      let cursor = 0;
      for (const seg of segments) {
        seg.x = cursor;
        cursor += measure(seg.text, seg);
      }
      width = cursor;
    }
    // Alignment offset inside the wrap frame (justify modes already fill it).
    const indent = blockWidth > 0
      ? align === "C"
        ? Math.max(0, Math.round((blockWidth - width) / 2))
        : align === "R"
          ? Math.max(0, blockWidth - width)
          : 0
      : 0;
    for (const seg of segments) seg.x += indent;
    const richLine: RichLine = { y, height, width: width + indent, segments };
    y += height + (base.lineSpacing ?? 0);
    layoutWidth = Math.max(layoutWidth, width + indent);
    return richLine;
  });

  const height = lines.reduce((sum, l) => sum + l.height, 0)
    + Math.max(0, lines.length - 1) * (base.lineSpacing ?? 0);
  return { width: blockWidth > 0 ? blockWidth : layoutWidth, height, lines };
}