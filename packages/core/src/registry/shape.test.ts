import { describe, it, expect } from 'vitest';
import type { LabelObjectBase } from '../types/LabelObject';
import { SHAPE_KINDS, paintShape, traceShape, type ShapePathCtx } from '../lib/shapeOutline';
import { shape, type ShapeProps } from './shape';

function recorder(): { ctx: ShapePathCtx; ops: string[] } {
  const ops: string[] = [];
  const ctx: ShapePathCtx = {
    beginPath: () => void ops.push('begin'),
    closePath: () => void ops.push('close'),
    moveTo: (x, y) => void ops.push(`m${x.toFixed(1)},${y.toFixed(1)}`),
    lineTo: (x, y) => void ops.push(`l${x.toFixed(1)},${y.toFixed(1)}`),
    bezierCurveTo: () => void ops.push('c'),
    arc: () => void ops.push('a'),
  };
  return { ctx, ops };
}

function leaf(kind: ShapeProps['kind'], extra: Partial<ShapeProps> = {}): LabelObjectBase & { type: 'shape'; props: ShapeProps } {
  return {
    id: 'shape-1',
    type: 'shape',
    x: 40,
    y: 60,
    props: {
      kind,
      width: 120,
      height: 80,
      thickness: 3,
      filled: false,
      color: 'B',
      rotation: 'N',
      ...extra,
    },
  } as LabelObjectBase & { type: 'shape'; props: ShapeProps };
}

describe('shape outlines', () => {
  it('every catalogue kind traces a non-empty path', () => {
    for (const kind of SHAPE_KINDS) {
      const { ctx, ops } = recorder();
      traceShape(ctx, kind, 120, 80, 4);
      expect(ops.length, kind).toBeGreaterThan(2);
      expect(ops.some((op) => op.startsWith('m') || op === 'a'), kind).toBe(true);
    }
  });

  it('outline mode clips and strokes inward; filled mode only fills', () => {
    const calls: string[] = [];
    const ctx = {
      ...recorder().ctx,
      save: () => void calls.push('save'),
      restore: () => void calls.push('restore'),
      clip: () => void calls.push('clip'),
      fill: () => void calls.push('fill'),
      stroke: () => void calls.push('stroke'),
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 0,
      lineJoin: 'miter',
      lineCap: 'butt',
    };
    paintShape(ctx, 'star5', 100, 100, 3, false);
    expect(calls).toContain('clip');
    expect(calls).toContain('stroke');
    expect(calls).not.toContain('fill');
    expect(ctx.lineWidth).toBe(6);

    calls.length = 0;
    paintShape(ctx, 'star5', 100, 100, 3, true);
    expect(calls).toContain('fill');
    expect(calls).not.toContain('clip');
  });
});

describe('shape emit', () => {
  it('ships the cached ^GFA when the host has no canvas', () => {
    const zpl = shape.toZPL(leaf('star5', { _gfaCache: '^GFA,8,8,1,FF' }));
    expect(zpl).toContain('^FO40,60');
    expect(zpl).toContain('^GFA,8,8,1,FF');
    expect(zpl.endsWith('^FS')).toBe(true);
  });

  it('degrades to a real box instead of silently printing nothing', () => {
    const zpl = shape.toZPL(leaf('moon'));
    expect(zpl).toContain('^GB120,80,3,B,0');
  });

  it('inverts the field for a white shape', () => {
    const zpl = shape.toZPL(leaf('heart', { color: 'W', _gfaCache: '^GFA,8,8,1,FF' }));
    expect(zpl).toContain('^FR^GFA');
  });

  it('drops a stale payload when geometry changes', () => {
    const next = shape.normalizeChanges?.(leaf('star5', { _gfaCache: '^GFA,8,8,1,FF' }), {
      props: { width: 200 },
    } as never);
    expect((next as { props: { _gfaCache?: string } }).props._gfaCache).toBeUndefined();
  });

  it('drops the payload when only the rotation changes', () => {
    const next = shape.normalizeChanges?.(leaf('star5', { _gfaCache: '^GFA,8,8,1,FF' }), {
      props: { rotation: 'R' },
    } as never);
    expect((next as { props: { _gfaCache?: string } }).props._gfaCache).toBeUndefined();
  });

  it('carries the cached bytes untouched, so a rotated shape keeps its bits', () => {
    const zpl = shape.toZPL(leaf('star5', { rotation: 'R', _gfaCache: '^GFA,8,16,2,FF' }));
    expect(zpl).toContain('^FO40,60');
    expect(zpl).toContain('^GFA,8,16,2,FF');
  });

  it('swaps the fallback box on a quarter turn', () => {
    expect(shape.toZPL(leaf('moon', { rotation: 'R' }))).toContain('^GB80,120,3,B,0');
    expect(shape.toZPL(leaf('moon', { rotation: 'I' }))).toContain('^GB120,80,3,B,0');
  });
});

describe('shape transform / anchor', () => {
  it('anchor box swaps axes on R/B only', () => {
    const obj = leaf('rect', { rotation: 'R' });
    expect(shape.anchorBox?.(obj)).toEqual({ x: 40, y: 60, width: 80, height: 120 });
    const upright = leaf('rect');
    expect(shape.anchorBox?.(upright)).toEqual({ x: 40, y: 60, width: 120, height: 80 });
  });

  it('resize commits in pre-rotation axes', () => {
    const ctx = { sx: 2, sy: 1, snap: (n: number) => n, nodeHeight: 0, anchor: null, resizeMode: 'frame' as const };
    // R turns the field: a horizontal drag scales the upright height.
    expect(shape.commitTransform?.(leaf('rect', { rotation: 'R' }), ctx)).toEqual({ width: 120, height: 160 });
    expect(shape.commitTransform?.(leaf('rect'), ctx)).toEqual({ width: 240, height: 80 });
  });
});
