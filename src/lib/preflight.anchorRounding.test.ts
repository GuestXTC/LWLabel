import { describe, expect, it } from "vitest";
import { computePreflight } from "@lwlabel/core/lib/preflight";
import type { LeafObject } from "@lwlabel/core/registry";
import type { LabelObject } from "@lwlabel/core/types/Group";
import type { PageLabel } from "@lwlabel/core/types/LabelConfig";

// 标签 100x50mm@8dpmm：可打印区 800 x 400 点。
const label = { widthMm: 100, heightMm: 50, dpmm: 8 } as PageLabel;

function box(id: string, x: number, y: number, width: number, height: number): LeafObject {
  return {
    id,
    type: "box",
    x,
    y,
    rotation: 0,
    props: { width, height, thickness: 2, filled: false, color: "B", rounding: 0 },
  } as LabelObject as LeafObject;
}

const kinds = (leaf: LeafObject, page: PageLabel = label) =>
  computePreflight([leaf], { label: page }, "mm").map((f) => f.kind);

describe("离版检查按打印机实际落点量框", () => {
  // ^FO 的坐标只能取整点，0.4 的点会被舍掉，所以右边缘刚好压在 800 上。
  it("原点向下取整后右边的 0.4 点不会误判越界", () => {
    expect(kinds(box("a", 700.4, 10, 100, 50))).toEqual([]);
  });

  // 0.5 进位到 701，右边缘 801，确实出界。
  it("原点进位后越界就报裁切", () => {
    expect(kinds(box("a", 700.5, 10, 100, 50))).toEqual(["offLabelClipped"]);
  });

  // ^FT 图形锚在底边：190.3 + 50.3 = 240.6，取整后 241，超出 240 点的标签。
  it("^FT 图形按取整后的底边量", () => {
    const low = { widthMm: 100, heightMm: 30, dpmm: 8 } as PageLabel;
    const ft = { ...box("a", 10, 190.3, 100, 50.3), positionType: "FT" } as unknown as LeafObject;
    expect(kinds(ft, low)).toEqual(["offLabelClipped"]);
  });
});
