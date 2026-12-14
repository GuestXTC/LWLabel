import { describe, expect, it } from "vitest";
import { pinchZoomPan, type PinchStart } from "./useCanvasPanZoom";

const start = (over: Partial<PinchStart> = {}): PinchStart => ({
  dist: 200,
  cx: 500,
  cy: 400,
  zoom: 1,
  panX: 0,
  panY: 0,
  ...over,
});

describe("pinchZoomPan", () => {
  it("两指分开 → 按比例放大", () => {
    expect(pinchZoomPan(start(), 500, 400, 400).zoom).toBeCloseTo(2);
  });

  it("两指靠拢 → 按比例缩小", () => {
    expect(pinchZoomPan(start(), 500, 400, 100).zoom).toBeCloseTo(0.5);
  });

  it("中点下方的画面保持不动（缩放不动点）", () => {
    const s = start({ zoom: 0.8, panX: 40, panY: -25 });
    const next = pinchZoomPan(s, 620, 310, 320); // 中点也移动了，同时放大 1.6 倍
    // content 在窗口上的位置 = dict * zoom + pan，缩放前后应当一致
    const before = { x: (s.cx - s.panX) / s.zoom, y: (s.cy - s.panY) / s.zoom };
    expect(before.x * next.zoom + next.panX).toBeCloseTo(620);
    expect(before.y * next.zoom + next.panY).toBeCloseTo(310);
  });

  it("夹在缩放上下限之间", () => {
    expect(pinchZoomPan(start({ zoom: 3.5 }), 0, 0, 4000).zoom).toBe(4);
    expect(pinchZoomPan(start({ zoom: 0.3 }), 0, 0, 10).zoom).toBe(0.25);
  });

  it("起点间距为 0 时不做除法（防御性）", () => {
    const next = pinchZoomPan(start({ dist: 0 }), 500, 400, 100);
    expect(next.zoom).toBe(1);
  });
});
