/**
 * 表格几何（二次开发新增，放 core 里让渲染与 ZPL 共用一套算法）。
 *
 * 表格是一个独立对象，几何全部由 props 算出：逐列宽 / 逐行高 → 网格线 → 每格文字。
 * 合并单元格 = 去掉被合并区域内部的分隔线，文字按整块居中。
 */

export type CellAlign = "L" | "C" | "R";

export interface TableMergeRect {
  /** 左上角行列（含） */
  r0: number;
  c0: number;
  /** 右下角行列（含） */
  r1: number;
  c1: number;
}

/** 几何需要的 props 子集（表格对象与表格对话框都满足这个形状）。 */
export interface TableGeometrySpec {
  rows: number;
  cols: number;
  /** 统一格宽/格高，dots；逐列/逐行没给时用这个 */
  cellW: number;
  cellH: number;
  colWidths?: number[];
  rowHeights?: number[];
  /** 内部分隔线宽，dots */
  lineWidth: number;
  /** 外框线宽，dots；缺省与内线相同 */
  outerLineWidth?: number;
  merges: TableMergeRect[];
}

export interface TableSegment {
  /** 起点（dots），相对表格左上角 */
  x: number;
  y: number;
  length: number;
  /** true = 竖线 */
  vertical: boolean;
  /** 是否外框边（用 outerLineWidth 画） */
  outer: boolean;
}

export interface TableCellText {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

/** 逐列宽度；没设或数量对不上就退回统一 cellW。 */
export function colWidthsOf(spec: TableGeometrySpec): number[] {
  const list = spec.colWidths;
  if (Array.isArray(list) && list.length === spec.cols && list.every((w) => Number.isFinite(w) && w > 0)) {
    return list;
  }
  return Array.from({ length: spec.cols }, () => spec.cellW);
}

/** 逐行高度；没设或数量对不上就退回统一 cellH。 */
export function rowHeightsOf(spec: TableGeometrySpec): number[] {
  const list = spec.rowHeights;
  if (Array.isArray(list) && list.length === spec.rows && list.every((h) => Number.isFinite(h) && h > 0)) {
    return list;
  }
  return Array.from({ length: spec.rows }, () => spec.cellH);
}

/** 每条网格线的 x 坐标（length = cols + 1）。c=0 为左边，c=cols 为右边。 */
export function colOffsets(spec: TableGeometrySpec): number[] {
  let acc = 0;
  const out = [0];
  for (const w of colWidthsOf(spec)) {
    acc += w;
    out.push(acc);
  }
  return out;
}

/** 每条网格线的 y 坐标（length = rows + 1）。 */
export function rowOffsets(spec: TableGeometrySpec): number[] {
  let acc = 0;
  const out = [0];
  for (const h of rowHeightsOf(spec)) {
    acc += h;
    out.push(acc);
  }
  return out;
}

/** 表格整体像素尺寸（dots）。 */
export function tableSize(spec: TableGeometrySpec): { width: number; height: number } {
  return {
    width: colOffsets(spec)[spec.cols] ?? 0,
    height: rowOffsets(spec)[spec.rows] ?? 0,
  };
}

/** 每个格子归属的区域编号；同一合并区域内的格子编号相同。 */
export function regionMap(spec: TableGeometrySpec): number[][] {
  const map: number[][] = Array.from({ length: spec.rows }, () => Array.from({ length: spec.cols }, () => -1));
  spec.merges.forEach((m, index) => {
    for (let r = m.r0; r <= m.r1; r += 1) {
      for (let c = m.c0; c <= m.c1; c += 1) {
        const row = map[r];
        if (row && row[c] !== undefined) row[c] = index;
      }
    }
  });
  return map;
}

/** 合并区域（含单格）的矩形；无合并时每格自成一块。 */
export function tableRegions(spec: TableGeometrySpec): TableMergeRect[] {
  const map = regionMap(spec);
  const out: TableMergeRect[] = [];
  for (let r = 0; r < spec.rows; r += 1) {
    for (let c = 0; c < spec.cols; c += 1) {
      const id = map[r]?.[c] ?? -1;
      if (id >= 0) {
        const m = spec.merges[id];
        if (m && m.r0 === r && m.c0 === c) out.push(m);
        continue;
      }
      const covered = spec.merges.some(
        (m) => r >= m.r0 && r <= m.r1 && c >= m.c0 && c <= m.c1 && !(m.r0 === r && m.c0 === c),
      );
      if (!covered) out.push({ r0: r, c0: c, r1: r, c1: c });
    }
  }
  return out;
}

function regionKey(map: number[][], r: number, c: number): string {
  const id = map[r]?.[c] ?? -2;
  return id >= 0 ? `m${id}` : `c${r}-${c}`;
}

/** 网格线：区域之间的分隔线 + 四周边框，坐标相对表格左上角。 */
export function tableSegments(spec: TableGeometrySpec): TableSegment[] {
  const map = regionMap(spec);
  const xs = colOffsets(spec);
  const ys = rowOffsets(spec);
  const segs: TableSegment[] = [];

  // 横线：r 从 0..rows，第 r 条线在每列上出现，除非上下两格同属一个合并块。
  for (let r = 0; r <= spec.rows; r += 1) {
    for (let c = 0; c < spec.cols; c += 1) {
      const above = r > 0 ? regionKey(map, r - 1, c) : `edge-top-${c}`;
      const below = r < spec.rows ? regionKey(map, r, c) : `edge-bottom-${c}`;
      if (above === below) continue;
      const outer = r === 0 || r === spec.rows;
      const len = (xs[c + 1] ?? 0) - (xs[c] ?? 0);
      segs.push({ x: xs[c] ?? 0, y: ys[r] ?? 0, length: len, vertical: false, outer });
    }
  }
  // 竖线：c 从 0..cols。
  for (let c = 0; c <= spec.cols; c += 1) {
    for (let r = 0; r < spec.rows; r += 1) {
      const left = c > 0 ? regionKey(map, r, c - 1) : `edge-left-${r}`;
      const right = c < spec.cols ? regionKey(map, r, c) : `edge-right-${r}`;
      if (left === right) continue;
      const outer = c === 0 || c === spec.cols;
      const len = (ys[r + 1] ?? 0) - (ys[r] ?? 0);
      segs.push({ x: xs[c] ?? 0, y: ys[r] ?? 0, length: len, vertical: true, outer });
    }
  }
  return dedupe(segs, spec.lineWidth);
}

/** 同一条边可能被多次生成（相邻行），按几何去重。 */
function dedupe(segs: TableSegment[], tol: number): TableSegment[] {
  const kept: TableSegment[] = [];
  for (const s of segs) {
    const dup = kept.some(
      (k) =>
        k.vertical === s.vertical &&
        Math.abs(k.x - s.x) < tol &&
        Math.abs(k.y - s.y) < tol &&
        Math.abs(k.length - s.length) < tol,
    );
    if (!dup) kept.push(s);
  }
  return kept;
}

/** 每块区域的文字（合并块只取左上角那格），空白格不出文字。 */
export function tableCellTexts(spec: TableGeometrySpec & { cells: string[][] }): TableCellText[] {
  const out: TableCellText[] = [];
  const xs = colOffsets(spec);
  const ys = rowOffsets(spec);
  for (const m of tableRegions(spec)) {
    const text = (spec.cells[m.r0]?.[m.c0] ?? "").trim();
    if (text === "") continue;
    const x0 = xs[m.c0] ?? 0;
    const x1 = xs[m.c1 + 1] ?? x0;
    const y0 = ys[m.r0] ?? 0;
    const y1 = ys[m.r1 + 1] ?? y0;
    out.push({
      x: x0,
      y: y0,
      width: Math.max(1, x1 - x0 - 1),
      height: y1 - y0,
      text,
    });
  }
  return out;
}

/** 相对表格左上角的点落在哪一格。 */
export function tableCellAt(spec: TableGeometrySpec, x: number, y: number): { r: number; c: number } | null {
  const xs = colOffsets(spec);
  const ys = rowOffsets(spec);
  if (x < (xs[0] ?? 0) || x > (xs[spec.cols] ?? 0)) return null;
  if (y < (ys[0] ?? 0) || y > (ys[spec.rows] ?? 0)) return null;
  let c = spec.cols - 1;
  for (let i = 0; i < spec.cols; i += 1) {
    if (x < (xs[i + 1] ?? 0)) {
      c = i;
      break;
    }
  }
  let r = spec.rows - 1;
  for (let i = 0; i < spec.rows; i += 1) {
    if (y < (ys[i + 1] ?? 0)) {
      r = i;
      break;
    }
  }
  return { r, c };
}

/** 覆盖某格的合并块（没有则 null）。 */
export function tableMergeAt(
  spec: TableGeometrySpec,
  r: number,
  c: number,
): TableMergeRect | null {
  return spec.merges.find((m) => r >= m.r0 && r <= m.r1 && c >= m.c0 && c <= m.c1) ?? null;
}
