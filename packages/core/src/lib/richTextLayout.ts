import type { ZplRotation } from "../registry/rotation";

/** A styled run as authored. Every field except `text`/`id` is optional and
 *  falls back to the object's base style. */
export interface RichRun {
  id: string;
  text: string;
  bold?: boolean;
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
}

export interface RichBase {
  fontHeight: number;
  fontWidth: number;
  rotation: ZplRotation;
  align?: "L" | "C" | "R";
  /** Extra dots stacked between lines. */
  lineSpacing?: number;
  /** Wrap frame in dots; 0 = no wrapping, hard breaks only. */
  blockWidth?: number;
}

/** Effective, fully-resolved style of one run (no inheritance left). */
interface ResolvedStyle {
  runId: string;
  bold: boolean;
  fontHeight: number;
  fontWidth: number;
  fontId?: string;
  color?: string;
  underline: boolean;
  script?: "super" | "sub";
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
  /** Vertical shift of this segment inside its line (super/subscript). */
  yOffset: number;
  fontHeight: number;
  fontWidth: number;
  fontId?: string;
  bold: boolean;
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
}

/** Resolve each run's inherited style and expand it into per-character atoms,
 *  cutting hard line breaks into the returned break flags. */
function expandRuns(runs: readonly RichRun[], base: RichBase): { atoms: Atom[]; hardBreaks: Set<number> } {
  const atoms: Atom[] = [];
  const hardBreaks = new Set<number>();
  for (const run of runs) {
    const requestedHeight = run.fontHeight && run.fontHeight > 0 ? run.fontHeight : base.fontHeight;
    const fontHeight = run.script
      ? Math.max(1, Math.round(requestedHeight * SCRIPT_SCALE))
      : requestedHeight;
    const style: ResolvedStyle = {
      runId: run.id,
      bold: run.bold ?? false,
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
    };
    for (const ch of run.text) {
      if (ch === "\n") {
        hardBreaks.add(atoms.length);
        continue;
      }
      atoms.push({ ch, style });
    }
  }
  return { atoms, hardBreaks };
}

/** Greedily wrap atoms into lines at hard breaks and the block width. */
function wrapIntoLines(
  atoms: readonly Atom[],
  hardBreaks: ReadonlySet<number>,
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
  for (let idx = 0; idx < atoms.length; idx += 1) {
    const atom = atoms[idx];
    if (!atom) continue;
    if (hardBreaks.has(idx)) {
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
  // A trailing hard break leaves an empty final line; keep it so the break is
  // visible (the line still occupies a row).
  return lines.filter((line, i) => line.length > 0 || (i === lines.length - 1 && hardBreaks.has(atoms.length)));
}

/** Lay out rich runs into positioned lines and segments. Pure: the same input
 *  always yields the same geometry. */
export function layoutRichText(
  runs: readonly RichRun[],
  base: RichBase,
  measure: RichMeasure,
): RichLayout {
  const { atoms, hardBreaks } = expandRuns(runs, base);
  const blockWidth = base.blockWidth ?? 0;
  const atomLines = wrapIntoLines(atoms, hardBreaks, blockWidth, measure);

  let y = 0;
  let layoutWidth = 0;
  const lines: RichLine[] = atomLines.map((lineAtoms) => {
    // Merge adjacent atoms that share the same resolved style into segments.
    const segments: RichSegment[] = [];
    let i = 0;
    while (i < lineAtoms.length) {
      let j = i;
      while (j + 1 < lineAtoms.length && lineAtoms[j + 1]?.style === lineAtoms[i]?.style) j += 1;
      const styleAtom = lineAtoms[i];
      if (!styleAtom) break;
      const style = styleAtom.style;
      const text = lineAtoms.slice(i, j + 1).map((a) => a.ch).join("");
      segments.push({
        runId: style.runId,
        text,
        x: 0,
        yOffset: 0,
        fontHeight: style.fontHeight,
        fontWidth: style.fontWidth,
        fontId: style.fontId,
        bold: style.bold,
        color: style.color,
        underline: style.underline || undefined,
        script: style.script,
      });
      i = j + 1;
    }
    const height = lineAtoms.reduce((m, a) => Math.max(m, a.style.fontHeight), 0);
    // Subscript drops below the baseline, superscript rises above it. Both stay
    // inside the line's row pitch so adjacent lines keep their spacing.
    for (const seg of segments) {
      seg.yOffset =
        seg.script === "super"
          ? -Math.round(height * 0.2)
          : seg.script === "sub"
            ? Math.round(height * 0.32)
            : 0;
    }
    // Segment x positions from the running measured advance.
    let cursor = 0;
    for (const seg of segments) {
      seg.x = cursor;
      cursor += measure(seg.text, seg);
    }
    const width = cursor;
    // Alignment offset inside the wrap frame.
    const align = base.align ?? "L";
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
