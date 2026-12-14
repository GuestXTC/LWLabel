import { describe, expect, it } from "vitest";
import {
  cellAt,
  colOffsets,
  makeTableSpec,
  mergeAt,
  mergeCells,
  rowOffsets,
  splitCell,
  tableRegions,
  tableSegments,
  tableSize,
  tableTexts,
} from "./tableLayout";

const W = 200;
const H = 80;

function grid(rows: number, cols: number) {
  const spec = makeTableSpec(rows, cols, W, H);
  spec.lineWidth = 2;
  return spec;
}

describe("tableLayout", () => {
  it("无合并时是 rows+1 条横线、cols+1 条竖线", () => {
    const spec = grid(3, 2);
    const segs = tableSegments(spec);
    const horizontal = segs.filter((s) => !s.vertical);
    const vertical = segs.filter((s) => s.vertical);
    // 4 条横线，每条被分成 2 段
    expect(horizontal.length).toBe(4 * 2);
    // 3 条竖线，每条被分成 3 段
    expect(vertical.length).toBe(3 * 3);
  });

  it("合并整行后，内部那条竖线消失", () => {
    const spec = grid(3, 2);
    spec.merges = [{ r0: 0, c0: 0, r1: 0, c1: 1 }];
    const segs = tableSegments(spec);
    const internal = segs.filter((s) => s.vertical && s.x === W && s.y === 0 && s.length === H);
    expect(internal).toHaveLength(0);
    // 第一行下面那条横线仍在（与第二行交界）
    expect(segs.some((s) => !s.vertical && s.y === H)).toBe(true);
  });

  it("合并块只有一条文本，位置覆盖整块", () => {
    const spec = grid(2, 2);
    spec.cells[0]![0] = "规格";
    spec.merges = [{ r0: 0, c0: 0, r1: 0, c1: 1 }];
    const regions = tableRegions(spec);
    expect(regions).toHaveLength(3);
    const texts = tableTexts(spec);
    const merged = texts[0];
    expect(merged?.text).toBe("规格");
    expect(merged?.width).toBe(W * 2 - 1);
  });

  it("空表格只出线条，空白格不再生成字段块", () => {
    const spec = grid(2, 2);
    expect(tableTexts(spec)).toHaveLength(0);
    spec.cells[1]![1] = "   ";
    expect(tableTexts(spec)).toHaveLength(0);
    spec.cells[0]![0] = " 名称 ";
    const texts = tableTexts(spec);
    expect(texts).toHaveLength(1);
    expect(texts[0]?.text).toBe("名称");
  });

  it("逐列宽/逐行高生效：分隔线跟着移动，格子尺寸按各自宽高", () => {
    const spec = grid(2, 2);
    spec.colWidths = [100, 200];
    spec.rowHeights = [60, 90];
    expect(colOffsets(spec)).toEqual([0, 100, 300]);
    expect(rowOffsets(spec)).toEqual([0, 60, 150]);
    expect(tableSize(spec)).toEqual({ width: 300, height: 150 });
    const verticals = tableSegments(spec).filter((s) => s.vertical);
    const midLine = verticals.filter((s) => s.x === 100);
    expect(midLine).toHaveLength(2);
    expect(midLine.map((s) => s.length).sort()).toEqual([60, 90]);
    spec.cells[0]![1] = "右列";
    const right = tableTexts(spec).find((t) => t.text === "右列");
    expect(right?.x).toBe(100);
    expect(right?.width).toBe(199);
  });

  it("逐列宽数量对不上时回退等宽", () => {
    const spec = grid(2, 3);
    spec.colWidths = [100, 200];
    expect(colOffsets(spec)).toEqual([0, W, W * 2, W * 3]);
  });

  it("按坐标定位单元格（右键合并/拆分用）", () => {
    const spec = grid(2, 2);
    expect(cellAt(spec, 10, 10)).toEqual({ r: 0, c: 0 });
    expect(cellAt(spec, W + 5, 5)).toEqual({ r: 0, c: 1 });
    expect(cellAt(spec, 5, H + 5)).toEqual({ r: 1, c: 0 });
    expect(cellAt(spec, W * 2 + 1, 5)).toBeNull();
    expect(cellAt(spec, -1, 5)).toBeNull();
  });

  it("合并右边一格：留下左格文字，右格清空，再拆分还原", () => {
    const spec = grid(1, 2);
    spec.cells[0]![0] = "名称";
    spec.cells[0]![1] = "值";
    const merged = mergeCells(spec, { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(merged).not.toBeNull();
    expect(merged?.merges).toEqual([{ r0: 0, c0: 0, r1: 0, c1: 1 }]);
    expect(merged?.cells[0]).toEqual(["名称", ""]);
    expect(tableRegions(merged!).find((m) => m.c0 === 0)?.c1).toBe(1);
    expect(mergeAt(merged!, 0, 1)).toEqual({ r0: 0, c0: 0, r1: 0, c1: 1 });
    const back = splitCell(merged!, 0, 1);
    expect(back?.merges).toEqual([]);
  });

  it("已经合并的格子不能再合并，拆分非合并格返回 null", () => {
    const spec = grid(2, 2);
    const merged = mergeCells(spec, { r: 0, c: 0 }, { r: 1, c: 0 });
    expect(mergeCells(merged!, { r: 0, c: 0 }, { r: 0, c: 1 })).toBeNull();
    expect(splitCell(spec, 0, 0)).toBeNull();
  });

  it("相邻两格的横向并不相连（分段绘制）", () => {
    const spec = grid(1, 3);
    const segs = tableSegments(spec);
    const top = segs.filter((s) => !s.vertical && s.y === 0);
    expect(top.every((s) => s.length === W)).toBe(true);
  });
});
