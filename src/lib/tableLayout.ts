/**
 * 表格布局 —— 二次开发便利层。
 *
 * 几何算法已经挪到 `@lwlabel/core/lib/tableGeometry`，渲染（TableObject）与打印
 * （registry/table 的 toZPL）共用同一份；这里只保留编辑用的表结构类型与合并/拆分
 * 这类纯函数，供表格编辑器使用。
 */
import {
  colOffsets,
  colWidthsOf,
  rowHeightsOf,
  rowOffsets,
  tableCellAt,
  tableMergeAt,
  tableRegions,
  tableSegments,
  tableSize,
  tableCellTexts,
  type CellAlign,
  type TableGeometrySpec,
  type TableMergeRect,
} from "@lwlabel/core/lib/tableGeometry";

export type { CellAlign, TableMergeRect, TableSegment, TableCellText } from "@lwlabel/core/lib/tableGeometry";
export {
  colOffsets,
  colWidthsOf,
  rowHeightsOf,
  rowOffsets,
  tableRegions,
  tableSegments,
  tableSize,
};

export type MergeRect = TableMergeRect;

/** 表格编辑器用的表结构（不含字号/字体等展示属性）。 */
export interface TableSpec extends TableGeometrySpec {
  /** 字号（字符高），dots */
  fontSize?: number;
  align?: CellAlign;
  cells: string[][];
}

export function emptyCells(rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
}

export function makeTableSpec(rows: number, cols: number, cellW: number, cellH: number): TableSpec {
  return {
    rows,
    cols,
    cellW,
    cellH,
    lineWidth: 2,
    outerLineWidth: 3,
    fontSize: Math.max(8, Math.round(cellH * 0.45)),
    align: "C",
    cells: emptyCells(rows, cols),
    merges: [],
  };
}

/** 每块区域的文字（合并块取左上角那格，空白格不出文字）。 */
export function tableTexts(spec: TableSpec) {
  return tableCellTexts(spec);
}

/** 相对表格左上角的点落在哪一格。 */
export const cellAt = tableCellAt;

/** 覆盖某格的合并块（没有则 null）。 */
export const mergeAt = tableMergeAt;

/** 把相邻两格并成一块；任一侧已被合并则不合法，返回 null。 */
export function mergeCells(
  spec: TableSpec,
  a: { r: number; c: number },
  b: { r: number; c: number },
): TableSpec | null {
  if (tableMergeAt(spec, a.r, a.c) || tableMergeAt(spec, b.r, b.c)) return null;
  const rect: TableMergeRect = {
    r0: Math.min(a.r, b.r),
    c0: Math.min(a.c, b.c),
    r1: Math.max(a.r, b.r),
    c1: Math.max(a.c, b.c),
  };
  if (rect.r0 === rect.r1 && rect.c0 === rect.c1) return null;
  const cells = spec.cells.map((row) => [...row]);
  // 合并块只保留左上角文字（左上角为空时取被并入的那一格）
  const keptText = (cells[rect.r0]?.[rect.c0] ?? "").trim()
    ? cells[rect.r0]?.[rect.c0] ?? ""
    : cells[b.r]?.[b.c] ?? "";
  for (let r = rect.r0; r <= rect.r1; r += 1) {
    for (let c = rect.c0; c <= rect.c1; c += 1) {
      const row = cells[r];
      if (row) row[c] = "";
    }
  }
  const topRow = cells[rect.r0];
  if (topRow) topRow[rect.c0] = keptText;
  return { ...spec, cells, merges: [...spec.merges, rect] };
}

/** 拆掉某格所在的合并块（还原成单格）。 */
export function splitCell(spec: TableSpec, r: number, c: number): TableSpec | null {
  const target = tableMergeAt(spec, r, c);
  if (!target) return null;
  return { ...spec, merges: spec.merges.filter((m) => m !== target) };
}
