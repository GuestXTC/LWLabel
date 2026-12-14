import { describe, it, expect, vi, afterEach } from 'vitest';
import type { LabelObjectBase } from '../types/LabelObject';
import type { TransformContext } from '../types/ZplEmit';
import { parseDesignFile, serializeDesign } from '../lib/designFile';
import { vector, vectorAnchorBox, type VectorProps } from './vector';
import { iconStrokeDots, vectorEmitDims, VECTOR_GRID } from '../lib/vectorRaster';

function leaf(extra: Partial<VectorProps> = {}): LabelObjectBase & { type: 'vector'; props: VectorProps } {
  return {
    id: 'icon-1',
    type: 'vector',
    x: 40,
    y: 60,
    props: { ...vector.defaultProps, ...extra },
  } as LabelObjectBase & { type: 'vector'; props: VectorProps };
}

describe('vector icon', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is registered under the shape group without a palette tile', () => {
    expect(vector.group).toBe('shape');
    expect(vector.paletteHidden).toBe(true);
    expect(vector.zplCmd).toBe('^GF');
  });

  it('ships a ^GB outline at the footprint when no canvas can rasterise (headless)', () => {
    const zpl = vector.toZPL(leaf());
    // Upright 80x80 at ^FO40,60, stroke 6 dots, black.
    expect(zpl).toMatch(/\^FO40,60/);
    expect(zpl).toMatch(/\^GB80,80,6,B,0\^FS/);
  });

  it('uses the cached ^GFA when the file carries one and inverts white with ^FR', () => {
    const black = vector.toZPL(leaf({ _gfaCache: '^GFA,10,4,1,,' }));
    expect(black).toContain('^FO40,60^GFA,10,4,1,,^FS');
    const white = vector.toZPL(leaf({ _gfaCache: '^GFA,10,4,1,,', color: 'W' }));
    expect(white).toContain('^FO40,60^FR^GFA,10,4,1,,^FS');
    expect(vector.toZPL(leaf({ _gfaCache: 'X', reverse: true }))).toBe('^LRY^FO40,60X^FS^LRN');
  });

  it('swaps the footprint on a quarter turn and keeps the upright box for the anchor', () => {
    const r = vectorAnchorBox(leaf({ rotation: 'R' }));
    expect(r).toEqual({ x: 40, y: 60, width: 80, height: 80 });
    const wide = vectorAnchorBox(leaf({ width: 120, height: 40, rotation: 'B' }));
    expect(wide).toEqual({ x: 40, y: 60, width: 40, height: 120 });
    expect(vectorEmitDims(120, 40, 'R')).toEqual({ width: 40, height: 120 });
    expect(vectorEmitDims(120, 40, 'N')).toEqual({ width: 120, height: 40 });
    // The headless fallback box takes the rotated footprint.
    expect(vector.toZPL(leaf({ width: 120, height: 40, rotation: 'R' }))).toMatch(/\^GB40,120,6,B,0/);
  });

  it('rides the stroke with a resize instead of pinning it like a box outline', () => {
    const tf = (sx: number, sy: number): TransformContext => ({ sx, sy, snap: (v) => v, nodeHeight: 0, anchor: null });
    const obj = leaf({ width: 80, height: 80, strokeWidth: 6 });
    const grow = vector.commitTransform!(obj, tf(0.5, 0.5));
    expect(grow).toEqual({ width: 40, height: 40, strokeWidth: 3 });
    // R/B swaps the drag axes before they reach the upright props.
    const turned = vector.commitTransform!(leaf({ width: 80, height: 40, strokeWidth: 6, rotation: 'R' }), tf(0.5, 1));
    expect(turned).toEqual({ width: 80, height: 20, strokeWidth: 3 });
    // Never thinner than one dot.
    expect(vector.commitTransform!(obj, tf(0.05, 0.05))).toMatchObject({ strokeWidth: 1 });
  });

  it('drops a cached payload on any edit that changes the bits', () => {
    const obj = leaf({ _gfaCache: 'OLD' });
    const size = vector.normalizeChanges!(obj, { props: { width: 30 } }) as { props: Record<string, unknown> };
    expect(size.props).toEqual({ width: 30, _gfaCache: undefined });
    const colour = vector.normalizeChanges!(obj, { props: { color: 'W' } }) as { props: Record<string, unknown> };
    // The printer colour only selects ^FR, the bits stay the same.
    expect(colour.props).toEqual({ color: 'W' });
  });

  it('seeds a fresh icon with the library tile stroke weight', () => {
    expect(VECTOR_GRID).toBe(24);
    expect(iconStrokeDots(80)).toBe(6);
    expect(iconStrokeDots(4)).toBe(1);
    expect(vector.defaultProps.strokeWidth).toBe(iconStrokeDots(80));
  });

  it('keeps the path, the stroke colour and the turn through a design-file roundtrip', () => {
    const icon = leaf({ strokeColor: '#d93025', rotation: 'R' });
    const json = serializeDesign({ widthMm: 100, heightMm: 60, dpmm: 8 }, [{ objects: [icon] }], []);
    const result = parseDesignFile(json);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('roundtrip rejected the icon');
    const pages = result.value.pages;
    const back = pages[0]?.objects[0] as { type: string; props: VectorProps };
    expect(back.type).toBe('vector');
    expect(back.props).toMatchObject({
      d: vector.defaultProps.d,
      width: 80,
      height: 80,
      strokeWidth: iconStrokeDots(80),
      strokeColor: '#d93025',
      color: 'B',
      rotation: 'R',
    });
  });

  it('rasterises the path through a canvas into ^GFA when one exists', () => {
    const calls: string[] = [];
    const ctx = {
      save: () => void calls.push('save'),
      restore: () => void calls.push('restore'),
      fillRect: () => void calls.push('fillRect'),
      translate: () => void calls.push('translate'),
      rotate: () => void calls.push('rotate'),
      scale: (x: number, y: number) => void calls.push(`scale:${x.toFixed(3)},${y.toFixed(3)}`),
      stroke: () => void calls.push('stroke'),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      lineCap: '',
      lineJoin: '',
      // 80x80 RGBA, every pixel black (opaque): one solid ^GFA block.
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(0) }),
    };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
    vi.stubGlobal('Path2D', class {
      d: string;
      constructor(d: string) {
        this.d = d;
      }
    });
    const zpl = vector.toZPL(leaf());
    expect(zpl).toContain('^GFA');
    expect(calls).toEqual(['fillRect', 'save', 'scale:3.333,3.333', 'stroke', 'restore']);
  });
});
