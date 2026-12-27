import { describe, it, expect } from "vitest";
import {
  cullLeavesToViewport,
  viewportDotsRect,
  VIEWPORT_CULL_MARGIN_PX,
  VIEWPORT_CULL_MIN_LEAVES,
  type ViewportProjection,
} from "./canvasViewport";

const baseView: ViewportProjection = {
  centerX: 400,
  centerY: 300,
  rotation: 0,
  offsetX: 100,
  offsetY: 100,
  scale: 8,
  dpmm: 8,
  viewLeft: 100,
  viewTop: 100,
  viewRight: 500,
  viewBottom: 420,
  marginPx: 0,
};

describe("viewportDotsRect", () => {
  it("converts an unrotated stage viewport into model dots", () => {
    // 8 px/mm means 1 screen px == 1 dot. Stage (100..500, 100..420) minus
    // the object origin (100,100) gives dots (0..400, 0..320).
    const r = viewportDotsRect(baseView);
    expect(r).toEqual({ left: 0, top: 0, right: 400, bottom: 320 });
  });

  it("respects different zoom and printer dpmm", () => {
    // 16 px/mm at 8 dpmm: 2 screen px per dot; stage offset shifts model zero.
    const r = viewportDotsRect({ ...baseView, scale: 16, offsetX: 0, offsetY: 0, viewLeft: 0, viewTop: 0, viewRight: 320, viewBottom: 160 });
    expect(r).toEqual({ left: 0, top: 0, right: 160, bottom: 80 });
  });

  it("expands the viewport by the guard margin", () => {
    const r = viewportDotsRect({ ...baseView, marginPx: VIEWPORT_CULL_MARGIN_PX });
    expect(r.left).toBe(-VIEWPORT_CULL_MARGIN_PX);
    expect(r.top).toBe(-VIEWPORT_CULL_MARGIN_PX);
    expect(r.right).toBe(400 + VIEWPORT_CULL_MARGIN_PX);
  });

  it("inverse-rotates a 90° view around the label centre", () => {
    // A 2:1 stage viewport rotated 90° maps to the swapped model range.
    const r = viewportDotsRect({ ...baseView, rotation: 90, viewLeft: 0, viewTop: 0, viewRight: 600, viewBottom: 300 });
    // Corners (0,0),(600,0),(600,300),(0,300) around (400,300) rotated -90°
    // become (100,700),(100,100),(400,100),(400,700): px x 100..400, y 100..700.
    // Subtract the object origin (100,100) -> dots x 0..300, y 0..600.
    expect(r.left).toBeCloseTo(0, 6);
    expect(r.right).toBeCloseTo(300, 6);
    expect(r.top).toBeCloseTo(0, 6);
    expect(r.bottom).toBeCloseTo(600, 6);
  });

  it("rotates around the label centre, not the stage origin", () => {
    const upright = viewportDotsRect(baseView);
    const rotated = viewportDotsRect({ ...baseView, rotation: 180 });
    // Same size, mirrored through the centre; with a symmetric viewport this
    // must preserve width/height rather than producing an empty range.
    expect(rotated.right - rotated.left).toBeCloseTo(upright.right - upright.left, 6);
    expect(rotated.bottom - rotated.top).toBeCloseTo(upright.bottom - upright.top, 6);
  });
});

describe("cullLeavesToViewport", () => {
  const leaf = (id: string, x: number, y: number, width = 20, height = 20) => ({ id, box: { x, y, width, height } });
  const boxOf = (l: { box: { x: number; y: number; width: number; height: number } }) => l.box;

  it("skips culling for small documents", () => {
    const leaves = Array.from({ length: VIEWPORT_CULL_MIN_LEAVES - 1 }, (_, i) => leaf(`l${i}`, i * 500, 0));
    const r = cullLeavesToViewport(leaves, boxOf, baseView);
    expect(r.cullingActive).toBe(false);
    expect(r.leaves).toHaveLength(leaves.length);
    expect(r.culled).toBe(0);
  });

  it("drops far-away leaves while keeping intersecting ones", () => {
    const leaves = Array.from({ length: 250 }, (_, i) => leaf(`l${i}`, i * 100, 0));
    // base view covers dots x 0..400; leaves at x=0,100,200,300,400 intersect.
    const r = cullLeavesToViewport(leaves, boxOf, baseView);
    expect(r.cullingActive).toBe(true);
    expect(r.culled).toBe(245);
    expect(r.leaves.map((l) => l.id)).toEqual(["l0", "l1", "l2", "l3", "l4"]);
  });

  it("keeps selected and inline-edited leaves even when off-screen", () => {
    const leaves = Array.from({ length: 220 }, (_, i) => leaf(`l${i}`, i * 100, 0));
    const keep = new Set(["l218", "l219"]);
    const r = cullLeavesToViewport(leaves, boxOf, baseView, { keep });
    expect(r.leaves.some((l) => l.id === "l218")).toBe(true);
    expect(r.leaves.some((l) => l.id === "l219")).toBe(true);
    expect(r.culled).toBe(213);
  });

  it("accepts a predicate keep", () => {
    const leaves = Array.from({ length: 220 }, (_, i) => leaf(`l${i}`, i * 100, 0));
    const r = cullLeavesToViewport(leaves, boxOf, baseView, { keep: (id) => id === "l200" });
    expect(r.leaves.some((l) => l.id === "l200")).toBe(true);
  });

  it("keeps leaves with no measurable box", () => {
    const leaves = Array.from({ length: 210 }, (_, i) => leaf(`l${i}`, i * 500, 0)).concat([leaf("broken", 0, 0)]);
    const r = cullLeavesToViewport(leaves, (l) => (l.id === "broken" ? null : l.box), baseView);
    expect(r.leaves.some((l) => l.id === "broken")).toBe(true);
  });

  it("can be disabled explicitly during special render passes", () => {
    const leaves = Array.from({ length: 300 }, (_, i) => leaf(`l${i}`, i * 500, 0));
    const r = cullLeavesToViewport(leaves, boxOf, baseView, { active: false });
    expect(r.cullingActive).toBe(false);
    expect(r.leaves).toHaveLength(300);
  });

  it("keeps a 6,000-object sheet inside a small mounted budget at 100% zoom", () => {
    // A 60 x 100 grid across a 1200 x 2000 mm sheet (9600 x 16000 dots at
    // 8 dpmm), like a dense imposition or a large asset register. The base
    // viewport is 400 x 320 dots, so only the cells inside that window plus
    // the guard margin should remain mounted.
    const cols = 60;
    const rows = 100;
    const step = 152; // 19 mm pitch at 8 dpmm
    const leaves = Array.from({ length: cols * rows }, (_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return leaf(`g${i}`, col * step + 16, row * step + 16, 112, 96);
    });
    const r = cullLeavesToViewport(leaves, boxOf, baseView);
    expect(r.cullingActive).toBe(true);
    expect(r.culled).toBeGreaterThan(5900);
    expect(r.leaves.length).toBeLessThan(20);
    // The first cell sits at (16, 16) and intersects the viewport (0..400,
    // 0..320) so it must stay; a cell far down the sheet must not.
    expect(r.leaves.some((l) => l.id === "g0")).toBe(true);
    expect(r.leaves.some((l) => l.id === "g5999")).toBe(false);
    // An off-screen selected object is still mounted for the Transformer.
    const withSelection = cullLeavesToViewport(leaves, boxOf, baseView, { keep: new Set(["g5999"]) });
    expect(withSelection.leaves.some((l) => l.id === "g5999")).toBe(true);
    expect(withSelection.leaves.length).toBe(r.leaves.length + 1);
  });

  it("keeps visible coverage when the view is rotated at 45°", () => {
    const leaves = Array.from({ length: 600 }, (_, i) => leaf(`r${i}`, (i % 30) * 60, Math.floor(i / 30) * 60, 50, 50));
    const view: ViewportProjection = {
      ...baseView,
      centerX: 300,
      centerY: 300,
      rotation: 45,
      offsetX: 0,
      offsetY: 0,
      viewLeft: 0,
      viewTop: 0,
      viewRight: 600,
      viewBottom: 600,
    };
    const r = cullLeavesToViewport(leaves, boxOf, view);
    // The axis-aligned bounding box of a 45° view spans more model space
    // than the screen rectangle, but must still cull the far corners.
    expect(r.cullingActive).toBe(true);
    expect(r.culled).toBeGreaterThan(400);
    expect(r.leaves.length).toBeGreaterThan(0);
  });
});