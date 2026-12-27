import { effectiveDpmm, LABELS_ACROSS_MAX, type LabelConfig } from "../types/LabelConfig";
import { variableOnLabel, type DesignVariable, type PrintedVariable } from "../types/Variable";
import { mmToDots } from "./coordinates";

type LabelsAcross = NonNullable<LabelConfig["labelsAcross"]>;

export type AcrossLabel = Pick<LabelConfig, "widthMm" | "heightMm" | "dpmm" | "jmDensity" | "labelsAcross">;

const ACROSS_DEFAULT_GAP_MM = 2;
/** Separate labels take ^FN slots in steps of 100; 100 labels reach ^FN9999. */
export const MAX_SHEET_LABELS = 100;

/** The row count a sheet can hold while its separate labels stay inside the ^FN range. */
export function maxSheetRows(across: LabelsAcross | undefined): number {
  const count = Math.max(1, across?.count ?? 1);
  return Math.max(1, Math.min(LABELS_ACROSS_MAX, Math.floor(MAX_SHEET_LABELS / count)));
}

/** A single label cell of a sheet, in dots from the sheet edge. */
export interface AcrossCellDots {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AcrossSheetLayout {
  /** Every cell of the sheet, in data order (row-major or column-major). */
  cellsDots: readonly AcrossCellDots[];
}

/** The setting at a new count. A count of 1 keeps the gap, so typing through it loses nothing. */
export function labelsAcrossWithCount(across: LabelsAcross | undefined, count: number): LabelsAcross {
  return { gapMm: ACROSS_DEFAULT_GAP_MM, ...across, count: Math.round(count) };
}

/** The setting at a new row count, seeding the row gap with the horizontal gap. */
export function labelsAcrossWithRows(across: LabelsAcross | undefined, rows: number): LabelsAcross {
  const seeded: LabelsAcross = { count: 1, gapMm: ACROSS_DEFAULT_GAP_MM, ...across };
  return {
    ...seeded,
    rows: Math.min(Math.max(1, Math.round(rows)), maxSheetRows(seeded)),
    rowGapMm: seeded.rowGapMm ?? seeded.gapMm,
  };
}

const marginTop = (across: LabelsAcross): number => across.marginTopMm ?? 0;
const marginBottom = (across: LabelsAcross): number => across.marginBottomMm ?? 0;
const marginLeft = (across: LabelsAcross): number => across.marginLeftMm ?? 0;
const marginRight = (across: LabelsAcross): number => across.marginRightMm ?? 0;
const rowCount = (across: LabelsAcross): number => across.rows ?? 1;
const rowGap = (across: LabelsAcross): number => across.rowGapMm ?? across.gapMm;

/** Whether the setting describes more than a single full-sheet label (more than one cell or sheet margins). */
export function hasSheetGrid(label: AcrossLabel): boolean {
  const across = label.labelsAcross;
  if (!across) return false;
  if (across.count > 1 || rowCount(across) > 1) return true;
  return marginTop(across) > 0 || marginBottom(across) > 0 || marginLeft(across) > 0 || marginRight(across) > 0;
}

/** Width in mm of one label cell, null for a single full-sheet label or a cell under one dot. */
export function acrossWidthMm(label: AcrossLabel): number | null {
  const across = label.labelsAcross;
  if (!across || !hasSheetGrid(label)) return null;
  const width = (label.widthMm - marginLeft(across) - marginRight(across) - (across.count - 1) * across.gapMm) / across.count;
  // Unrounded, as a width that rounds up to a dot can fall between two dots.
  return width * effectiveDpmm(label) >= 1 ? width : null;
}

/** Height in mm of one label cell, null for a single full-sheet label or a cell under one dot. */
export function acrossHeightMm(label: AcrossLabel): number | null {
  const across = label.labelsAcross;
  if (!across || !hasSheetGrid(label)) return null;
  const rows = rowCount(across);
  const height = (label.heightMm - marginTop(across) - marginBottom(across) - (rows - 1) * rowGap(across)) / rows;
  return height * effectiveDpmm(label) >= 1 ? height : null;
}

/** The gap in mm that yields labels of this width, 0 when the sheet cannot hold them. */
export function acrossGapForWidthMm(label: AcrossLabel, widthMm: number): number {
  const across = label.labelsAcross;
  const count = across?.count ?? 1;
  if (!across || count < 2) return 0;
  return Math.max(0, (label.widthMm - marginLeft(across) - marginRight(across) - count * widthMm) / (count - 1));
}

/** The vertical gap in mm that yields labels of this height, 0 when the sheet cannot hold them. */
export function acrossRowGapForHeightMm(label: AcrossLabel, heightMm: number): number {
  const across = label.labelsAcross;
  const rows = across ? rowCount(across) : 1;
  if (!across || rows < 2) return 0;
  return Math.max(0, (label.heightMm - marginTop(across) - marginBottom(across) - rows * heightMm) / (rows - 1));
}

export interface AcrossLayout {
  /** Left edge and width of each column of the first row, from the liner edge. */
  labelsDots: readonly { x: number; width: number }[];
  /** The gaps between the labels of the first row, empty when they meet. */
  gapsDots: readonly { x: number; width: number }[];
}

/** Every label cell of the sheet in data order, in dots. Null for a single label or a grid that does not fit. */
export function sheetLayoutDots(label: AcrossLabel): AcrossSheetLayout | null {
  const across = label.labelsAcross;
  if (!across || !hasSheetGrid(label)) return null;
  const widthMm = acrossWidthMm(label);
  const heightMm = acrossHeightMm(label);
  if (widthMm === null || heightMm === null) return null;
  const dpmm = effectiveDpmm(label);
  const cols = across.count;
  const rows = rowCount(across);
  if (cols * rows > MAX_SHEET_LABELS) return null;
  const pitchX = widthMm + across.gapMm;
  const pitchY = heightMm + rowGap(across);
  const left = marginLeft(across);
  const top = marginTop(across);
  const cellAt = (r: number, c: number): AcrossCellDots => {
    const xMm = left + c * pitchX;
    const yMm = top + r * pitchY;
    // Each edge rounds on its own, so no rounding carries across the grid and cells without a gap meet on one dot.
    const x = mmToDots(xMm, dpmm);
    const y = mmToDots(yMm, dpmm);
    return {
      x,
      y,
      width: mmToDots(xMm + widthMm, dpmm) - x,
      height: mmToDots(yMm + heightMm, dpmm) - y,
    };
  };
  const positions: { r: number; c: number }[] = [];
  if (across.order === "column") {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) positions.push({ r, c });
  } else {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) positions.push({ r, c });
  }
  const cellsDots = positions.map(({ r, c }) => cellAt(r, c));
  if (cellsDots.some((cell) => cell.width < 1 || cell.height < 1)) return null;
  return { cellsDots };
}

/** The labels of the first row and the gaps between them, in dots (legacy single-row shape). */
export function acrossLayoutDots(label: AcrossLabel): AcrossLayout | null {
  const sheet = sheetLayoutDots(label);
  if (!sheet || !label.labelsAcross) return null;
  // Spatial first row: top-most y, then left-to-right.
  const topY = Math.min(...sheet.cellsDots.map((cell) => cell.y));
  const firstRow = sheet.cellsDots
    .filter((cell) => cell.y === topY)
    .map((cell) => ({ x: cell.x, width: cell.width }))
    .sort((a, b) => a.x - b.x);
  const gapsDots = firstRow.slice(1).flatMap((next, k) => {
    const prev = firstRow[k];
    const x = prev ? prev.x + prev.width : next.x;
    return next.x > x ? [{ x, width: next.x - x }] : [];
  });
  return { labelsDots: firstRow, gapsDots };
}

/** The records one print of the page reads: one for every label cell where each label is its own, else one. */
export function recordsPerPrint(label: AcrossLabel): number {
  return label.labelsAcross?.separate ? sheetLayoutDots(label)?.cellsDots.length ?? 1 : 1;
}

/** The index of the first record of the print that reads the record at `index`. */
export function printStart(index: number, perPrint: number): number {
  return index - (index % perPrint);
}

/** The index of the first record of every print of `total` records. */
export function printStarts(total: number, perPrint: number): number[] {
  return Array.from({ length: Math.ceil(total / perPrint) }, (_, i) => i * perPrint);
}

/** The records of the print that starts at `first`. */
export function recordsOfPrint<R>(records: readonly R[], first: number, perPrint: number): R[] {
  return records.slice(first, first + perPrint);
}

/** The records grouped by the print that reads them. */
export function printsOf<R>(records: readonly R[], perPrint: number): R[][] {
  return printStarts(records.length, perPrint).map((first) => recordsOfPrint(records, first, perPrint));
}

/** The first and last record number of the print holding the record at `index`, counted from one. */
export function printSpan(index: number, total: number, perPrint: number): { first: number; last: number } {
  const start = printStart(index, perPrint);
  return { first: start + 1, last: Math.min(start + perPrint, total) };
}

/** Whether a print reads more than one record. */
export function spansRecords(span: { first: number; last: number }): boolean {
  return span.last > span.first;
}

/** The record numbers of a print, a range where it reads more than one. */
export function printSpanText(span: { first: number; last: number }): string {
  return spansRecords(span) ? `${span.first}–${span.last}` : String(span.first);
}

/** Whether a change of the grid renumbers slots, which separate labels do. */
export function movesRowSlots(before: AcrossLabel, after: AcrossLabel): boolean {
  const [a, b] = [before.labelsAcross, after.labelsAcross];
  const same =
    a?.count === b?.count &&
    a?.gapMm === b?.gapMm &&
    a?.rows === b?.rows &&
    a?.rowGapMm === b?.rowGapMm &&
    a?.marginTopMm === b?.marginTopMm &&
    a?.marginBottomMm === b?.marginBottomMm &&
    a?.marginLeftMm === b?.marginLeftMm &&
    a?.marginRightMm === b?.marginRightMm &&
    a?.order === b?.order &&
    a?.separate === b?.separate;
  return !same && (a?.separate === true || b?.separate === true);
}

/** How many labels a short print reaches, undefined where the grid is full or there is no print. */
export function labelsReached(label: AcrossLabel, print: { records: readonly unknown[] } | null): number | undefined {
  return print && print.records.length < recordsPerPrint(label) ? print.records.length : undefined;
}

/** The variables a print of the sheet holds, one set for every label of a separate grid. */
export function variablesOnRow(label: AcrossLabel, variables: readonly DesignVariable[]): readonly PrintedVariable[] {
  const labels = recordsPerPrint(label);
  return labels === 1 ? variables : Array.from({ length: labels }, (_, k) => variables.map((v) => variableOnLabel(v, k))).flat();
}