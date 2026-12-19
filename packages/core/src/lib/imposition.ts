/**
 * Multi-label imposition: tile one made label many times on a larger sheet.
 *
 * The solver works purely in millimetres. It answers the questions the output
 * dialog asks (how many columns and rows fit, whether a 90° rotation saves
 * paper, and how small the margins may become before another row or column
 * stops fitting), then leaves raster composition to the caller.
 */

export type ImpositionRotation = 0 | 90;

export interface ImpositionRequest {
  sheetWidthMm: number;
  sheetHeightMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  /** Sheet margin in mm; reduced only when `optimizeMargins` is on. */
  marginMm?: number;
  gapXMm?: number;
  gapYMm?: number;
  /** Fixed column/row count; `null` or omitted lets the solver use every slot that fits. */
  columns?: number | null;
  rows?: number | null;
  /** Try a 90° rotation of the label when it fits more labels per sheet. */
  allowRotate?: boolean;
  /** Shrink margins and gaps (down to the minimums below) when that yields more labels per sheet. */
  optimizeMargins?: boolean;
  minMarginMm?: number;
  minGapMm?: number;
}

export interface ImpositionPlacement {
  col: number;
  row: number;
  /** Left edge and top edge on the sheet, in mm. */
  xMm: number;
  yMm: number;
  /** Footprint on the sheet; after a 90° label rotation width/height are swapped. */
  widthMm: number;
  heightMm: number;
  rotation: ImpositionRotation;
}

export interface ImpositionPlan {
  columns: number;
  rows: number;
  perSheet: number;
  rotation: ImpositionRotation;
  marginMm: number;
  gapXMm: number;
  gapYMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  placements: ImpositionPlacement[];
  /** Share of the sheet area covered by label footprints, 0..1. */
  utilization: number;
  /** False when neither the label nor the sheet dimensions are usable. */
  feasible: boolean;
}

export interface ImpositionRun extends ImpositionPlan {
  totalLabels: number;
  sheetsNeeded: number;
  /** Labels on the final, possibly partly filled sheet. */
  lastSheetCount: number;
  /** Sheets saved against printing one label per sheet. */
  savedSheets: number;
  paperSavePct: number;
}

const EPS = 1e-6;
const nonNegative = (value: number | undefined, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;

interface FitInput {
  sheetWidthMm: number;
  sheetHeightMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  marginMm: number;
  gapXMm: number;
  gapYMm: number;
  rotation: ImpositionRotation;
  columns: number | null;
  rows: number | null;
}

interface Candidate {
  columns: number;
  rows: number;
  perSheet: number;
  placements: ImpositionPlacement[];
  utilization: number;
}

function fitGrid(input: FitInput): Candidate | null {
  const { sheetWidthMm, sheetHeightMm, labelWidthMm, labelHeightMm, marginMm, gapXMm, gapYMm, rotation } = input;
  const tileW = rotation === 90 ? labelHeightMm : labelWidthMm;
  const tileH = rotation === 90 ? labelWidthMm : labelHeightMm;
  const availW = sheetWidthMm - 2 * marginMm + EPS;
  const availH = sheetHeightMm - 2 * marginMm + EPS;
  if (tileW <= 0 || tileH <= 0 || availW + EPS < tileW || availH + EPS < tileH) return null;
  const maxCols = Math.floor((availW + gapXMm) / (tileW + gapXMm));
  const maxRows = Math.floor((availH + gapYMm) / (tileH + gapYMm));
  if (maxCols < 1 || maxRows < 1) return null;
  const columnCount = input.columns === null ? maxCols : Math.min(Math.max(1, Math.trunc(input.columns)), maxCols);
  const rowCount = input.rows === null ? maxRows : Math.min(Math.max(1, Math.trunc(input.rows)), maxRows);
  if (!Number.isFinite(columnCount) || !Number.isFinite(rowCount) || columnCount < 1 || rowCount < 1) return null;
  const placements: ImpositionPlacement[] = [];
  for (let row = 0; row < rowCount; row++) {
    for (let col = 0; col < columnCount; col++) {
      placements.push({
        col,
        row,
        xMm: marginMm + col * (tileW + gapXMm),
        yMm: marginMm + row * (tileH + gapYMm),
        widthMm: tileW,
        heightMm: tileH,
        rotation,
      });
    }
  }
  const perSheet = placements.length;
  const sheetArea = sheetWidthMm * sheetHeightMm;
  return {
    columns: columnCount,
    rows: rowCount,
    perSheet,
    placements,
    utilization: sheetArea > 0 ? Math.min(1, (perSheet * tileW * tileH) / sheetArea) : 0,
  };
}

const unique = (values: readonly number[]): number[] => {
  const sorted = [...values].sort((a, b) => b - a);
  const out: number[] = [];
  for (const value of sorted) {
    if (!out.some((v) => Math.abs(v - value) < 1e-9)) out.push(value);
  }
  return out;
};

/**
 * Solves the tightest useful layout. Larger margins and gaps are tried first so
 * they stay in place whenever they do not cost a slot; `optimizeMargins` adds
 * smaller candidates only when the result is strictly better.
 */
export function planImposition(request: ImpositionRequest): ImpositionPlan {
  const sheetWidthMm = request.sheetWidthMm;
  const sheetHeightMm = request.sheetHeightMm;
  const labelWidthMm = request.labelWidthMm;
  const labelHeightMm = request.labelHeightMm;
  const feasibleDims =
    sheetWidthMm > 0 && sheetHeightMm > 0 && labelWidthMm > 0 && labelHeightMm > 0;
  const empty: ImpositionPlan = {
    columns: 0,
    rows: 0,
    perSheet: 0,
    rotation: 0,
    marginMm: nonNegative(request.marginMm, 0),
    gapXMm: nonNegative(request.gapXMm, 0),
    gapYMm: nonNegative(request.gapYMm, 0),
    sheetWidthMm,
    sheetHeightMm,
    placements: [],
    utilization: 0,
    feasible: false,
  };
  if (!feasibleDims) return empty;

  const margin = nonNegative(request.marginMm, 0);
  const gapX = nonNegative(request.gapXMm, 0);
  const gapY = nonNegative(request.gapYMm, 0);
  const minMargin = Math.min(margin, nonNegative(request.minMarginMm, 0));
  const minGap = Math.min(gapX, gapY, nonNegative(request.minGapMm, 0));
  const margins = request.optimizeMargins ? unique([margin, Math.min(margin, 1), minMargin]) : [margin];
  const gapXs = request.optimizeMargins ? unique([gapX, Math.min(gapX, 0.5), Math.min(gapX, minGap)]) : [gapX];
  const gapYs = request.optimizeMargins ? unique([gapY, Math.min(gapY, 0.5), Math.min(gapY, minGap)]) : [gapY];
  const rotations: ImpositionRotation[] = request.allowRotate ? [0, 90] : [0];
  const columns = request.columns === null || request.columns === undefined ? null : request.columns;
  const rows = request.rows === null || request.rows === undefined ? null : request.rows;

  let best: { candidate: Candidate; rotation: ImpositionRotation; margin: number; gapX: number; gapY: number } | null = null;
  for (const rotation of rotations) {
    for (const m of margins) {
      for (const gx of gapXs) {
        for (const gy of gapYs) {
          const candidate = fitGrid({
            sheetWidthMm,
            sheetHeightMm,
            labelWidthMm,
            labelHeightMm,
            marginMm: m,
            gapXMm: gx,
            gapYMm: gy,
            rotation,
            columns,
            rows,
          });
          if (!candidate) continue;
          if (!best || candidate.perSheet > best.candidate.perSheet) {
            best = { candidate, rotation, margin: m, gapX: gx, gapY: gy };
          }
        }
      }
    }
  }
  if (!best) return empty;
  return {
    ...best.candidate,
    rotation: best.rotation,
    marginMm: best.margin,
    gapXMm: best.gapX,
    gapYMm: best.gapY,
    sheetWidthMm,
    sheetHeightMm,
    feasible: true,
  };
}

/** Extends a plan to a concrete print run: sheets needed, final-sheet fill and paper saved. */
export function planImpositionRun(request: ImpositionRequest, totalLabels: number): ImpositionRun {
  const plan = planImposition(request);
  const total = Math.max(0, Math.trunc(totalLabels));
  const sheetsNeeded = plan.perSheet > 0 ? Math.ceil(total / plan.perSheet) : 0;
  const lastSheetCount = plan.perSheet > 0 ? total - (sheetsNeeded - 1) * plan.perSheet : 0;
  const savedSheets = sheetsNeeded > 0 ? Math.max(0, total - sheetsNeeded) : 0;
  const paperSavePct = total > 0 && sheetsNeeded > 0 ? (savedSheets / total) * 100 : 0;
  return { ...plan, totalLabels: total, sheetsNeeded, lastSheetCount, savedSheets, paperSavePct };
}