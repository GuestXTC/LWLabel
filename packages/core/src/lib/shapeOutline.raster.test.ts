import { describe, it, expect } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { applyShapeRotation, paintShape, traceShape, type ShapePaintCtx, type ShapePathCtx } from './shapeOutline';
import { shapeEmitDims } from './shapeRaster';

function inkRatio(kind: Parameters<typeof paintShape>[1], filled: boolean, w = 120, h = 80): number {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  paintShape(ctx as unknown as ShapePaintCtx, kind, w, h, 4, filled);
  const data = ctx.getImageData(0, 0, w, h).data;
  let black = 0;
  for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 255) < 128) black++;
  return black / (w * h);
}

describe('shape raster', () => {
  it('a filled star covers a printable fraction of its box', () => {
    const ratio = inkRatio('star5', true);
    expect(ratio).toBeGreaterThan(0.12);
    expect(ratio).toBeLessThan(0.55);
  });

  it('an outlined star leaves the middle empty', () => {
    const filled = inkRatio('star5', true);
    const outline = inkRatio('star5', false);
    expect(outline).toBeGreaterThan(0);
    expect(outline).toBeLessThan(filled * 0.6);
  });

  it('a filled arrow puts ink on the shaft and the head, none in the corners', () => {
    const canvas = createCanvas(160, 80);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 160, 80);
    paintShape(ctx as unknown as ShapePaintCtx, 'arrowRight', 160, 80, 4, true);
    const at = (x: number, y: number) => (ctx.getImageData(x, y, 1, 1).data[0] ?? 255) < 128;
    expect(at(20, 40)).toBe(true); // shaft
    expect(at(150, 40)).toBe(true); // tip
    expect(at(2, 2)).toBe(false); // top-left corner stays blank
    expect(at(20, 2)).toBe(false);
  });

  it('a moon keeps its crescent hole empty', () => {
    const canvas = createCanvas(120, 120);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 120, 120);
    paintShape(ctx as unknown as ShapePaintCtx, 'moon', 120, 120, 4, true);
    const at = (x: number, y: number) => (ctx.getImageData(x, y, 1, 1).data[0] ?? 255) < 128;
    expect(at(70, 60)).toBe(false); // inside the bite
    expect(at(20, 60)).toBe(true); // left limb of the crescent
  });

  it('an outlined moon stays one crescent, not two stacked ellipses', () => {
    // The old two-ring geometry stroked both ring outlines, which reads as two
    // full ellipses (~2x a single ellipse perimeter). One crescent is less.
    expect(inkRatio('moon', false)).toBeLessThan(inkRatio('ellipse', false) * 1.2);
  });

  it('traces the moon as a single closed contour', () => {
    const calls: string[] = [];
    const rec: ShapePathCtx = {
      beginPath: () => calls.push('beginPath'),
      closePath: () => calls.push('closePath'),
      moveTo: () => calls.push('moveTo'),
      lineTo: () => calls.push('lineTo'),
      bezierCurveTo: () => calls.push('bezierCurveTo'),
      arc: () => calls.push('arc'),
    };
    traceShape(rec, 'moon', 120, 120, 3);
    expect(calls.filter((c) => c === 'moveTo')).toHaveLength(1);
    expect(calls.filter((c) => c === 'closePath')).toHaveLength(1);
  });

  it('a quarter turn emits a swapped box and turns the artwork with it', () => {
    expect(shapeEmitDims(160, 80, 'N')).toEqual({ width: 160, height: 80 });
    expect(shapeEmitDims(160, 80, 'R')).toEqual({ width: 80, height: 160 });
    expect(shapeEmitDims(160, 80, 'B')).toEqual({ width: 80, height: 160 });
    expect(shapeEmitDims(160, 80, 'I')).toEqual({ width: 160, height: 80 });

    // Upright arrow points right; R must point it down in an 80x160 box.
    const canvas = createCanvas(80, 160);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 80, 160);
    applyShapeRotation(ctx, 'R', 80, 160);
    paintShape(ctx as unknown as ShapePaintCtx, 'arrowRight', 160, 80, 4, true);
    const at = (x: number, y: number) => (ctx.getImageData(x, y, 1, 1).data[0] ?? 255) < 128;
    expect(at(40, 150)).toBe(true); // tip, now at the bottom
    expect(at(40, 20)).toBe(true); // shaft, now near the top
    expect(at(75, 5)).toBe(false); // source top-left corner landed at top-right
  });

  it('B turns the same artwork the other way', () => {
    const canvas = createCanvas(80, 160);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 80, 160);
    applyShapeRotation(ctx, 'B', 80, 160);
    paintShape(ctx as unknown as ShapePaintCtx, 'arrowRight', 160, 80, 4, true);
    const at = (x: number, y: number) => (ctx.getImageData(x, y, 1, 1).data[0] ?? 255) < 128;
    expect(at(40, 10)).toBe(true); // tip, now at the top
    expect(at(40, 140)).toBe(true); // shaft, now near the bottom
  });
});
