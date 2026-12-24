import { describe, expect, it } from "vitest";
import { SCREEN_PX_PER_MM } from "@lwlabel/core/lib/coordinates";
import { FIT_VIEW_RATIO, fitZoomForCanvas } from "./canvasFit";

describe("fitZoomForCanvas", () => {
  it("fits the limiting width edge to 97% of the usable canvas", () => {
    const zoom = fitZoomForCanvas(999, 999, 100, 40);
    expect(zoom).toBeCloseTo((999 * FIT_VIEW_RATIO) / (100 * SCREEN_PX_PER_MM));
    expect(100 * SCREEN_PX_PER_MM * zoom).toBeCloseTo(999 * 0.97);
  });

  it("fits the limiting height edge to 97% when height is tighter", () => {
    const zoom = fitZoomForCanvas(1400, 600, 100, 70);
    expect(zoom).toBeCloseTo((600 * FIT_VIEW_RATIO) / (70 * SCREEN_PX_PER_MM));
    expect(70 * SCREEN_PX_PER_MM * zoom).toBeCloseTo(600 * 0.97);
  });

  it("falls back to 100% until the canvas has been measured", () => {
    expect(fitZoomForCanvas(0, 600, 100, 70)).toBe(1);
    expect(fitZoomForCanvas(800, 0, 100, 70)).toBe(1);
  });
});