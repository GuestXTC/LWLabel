import { describe, it, expect } from 'vitest';
import { svgToNativeObjects } from './svgNative';

const wrap = (body: string, attrs = 'viewBox="0 0 24 24"'): string => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

describe('svgToNativeObjects', () => {
  it('maps an outlined rect to a native box scaled to the target dots', () => {
    const r = svgToNativeObjects(wrap('<rect x="2" y="3" width="10" height="6" fill="none" stroke="#000" stroke-width="2"/>'), 240);
    expect(r).not.toBeNull();
    expect(r!.width).toBe(240);
    expect(r!.height).toBe(240);
    expect(r!.objects).toEqual([
      { type: 'box', x: 20, y: 30, props: { width: 100, height: 60, thickness: 20, filled: false, color: 'B', rounding: 0 } },
    ]);
  });

  it('maps a filled rect and keeps its corner rounding index', () => {
    const r = svgToNativeObjects(wrap('<rect x="0" y="0" width="20" height="10" rx="2.5" fill="#000" stroke="none"/>'), 200);
    expect(r!.objects).toHaveLength(1);
    expect(r!.objects[0]).toMatchObject({ type: 'box', props: { filled: true, rounding: 0 } });
    const outline = svgToNativeObjects(wrap('<rect x="0" y="0" width="20" height="10" rx="2.5" fill="none" stroke="#000"/>'), 200);
    expect(outline!.objects[0]).toMatchObject({ type: 'box', props: { filled: false, rounding: 4 } });
  });

  it('maps line, polyline and polygon strokes to native line segments', () => {
    const r = svgToNativeObjects(
      wrap('<g fill="none" stroke="#000"><line x1="0" y1="0" x2="10" y2="0"/><polyline points="0,0 0,10 10,10"/><polygon points="0,0 10,0 10,10"/></g>'),
      240,
    );
    expect(r!.objects.map((o) => o.type)).toEqual(['line', 'line', 'line', 'line', 'line', 'line']);
    expect(r!.objects[0]).toMatchObject({ x: 0, y: 0, props: { angle: 0, length: 100, thickness: 10, color: 'B' } });
    expect(r!.objects[1]).toMatchObject({ props: { angle: 90, length: 100 } });
    // polygon closes back to its first point: (10,10) -> (0,0) is 135°
    const last = r!.objects[r!.objects.length - 1]!;
    expect(last.props.angle).toBe(225);
    expect(last.props.length).toBe(141);
  });

  it('maps circle and ellipse to native ellipse objects', () => {
    const r = svgToNativeObjects(
      wrap('<circle cx="12" cy="12" r="6" fill="none" stroke="#000" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="8" ry="4" fill="#000"/>'),
      240,
    );
    expect(r!.objects).toEqual([
      { type: 'ellipse', x: 60, y: 60, props: { width: 120, height: 120, thickness: 15, filled: false, color: 'B' } },
      { type: 'ellipse', x: 40, y: 80, props: { width: 160, height: 80, thickness: 1, filled: true, color: 'B' } },
    ]);
  });

  it('emits both a fill and an outline when a shape has fill and stroke', () => {
    const r = svgToNativeObjects(wrap('<rect x="0" y="0" width="10" height="10" fill="black" stroke="black"/>'), 240);
    expect(r!.objects.map((o) => o.props.filled)).toEqual([true, false]);
  });

  it('maps linear path commands (M/L/H/V/Z, relative included) to native lines', () => {
    const r = svgToNativeObjects(wrap('<path d="M2 2 H12 V12 h-10 Z" fill="none" stroke="#000"/>'), 240);
    expect(r!.objects).toHaveLength(4);
    expect(r!.objects.every((o) => o.type === 'line')).toBe(true);
    expect(r!.objects[0]).toMatchObject({ x: 20, y: 20, props: { angle: 0, length: 100 } });
  });

  it('falls back (null) on curves, transforms, inline style, text, or non-rect fills', () => {
    expect(svgToNativeObjects(wrap('<path d="M0 0 C1 1 2 2 3 3" fill="none" stroke="#000"/>'), 240)).toBeNull();
    expect(svgToNativeObjects(wrap('<rect width="10" height="10" transform="rotate(45)" fill="none" stroke="#000"/>'), 240)).toBeNull();
    expect(svgToNativeObjects(wrap('<rect width="10" height="10" style="fill:none" stroke="#000"/>'), 240)).toBeNull();
    expect(svgToNativeObjects(wrap('<text x="0" y="10">hi</text>'), 240)).toBeNull();
    expect(svgToNativeObjects(wrap('<polygon points="0,0 10,0 5,8" fill="#000" stroke="none"/>'), 240)).toBeNull();
  });

  it('preserves the viewBox aspect ratio inside the target square', () => {
    const r = svgToNativeObjects('<svg viewBox="0 0 100 50"><rect x="0" y="0" width="100" height="50" fill="none" stroke="#000"/></svg>', 200);
    expect(r).not.toBeNull();
    expect(r!.width).toBe(200);
    expect(r!.height).toBe(100);
    expect(r!.objects[0]).toMatchObject({ type: 'box', props: { width: 200, height: 100 } });
  });

  it('returns null when nothing drawable remains', () => {
    expect(svgToNativeObjects('<svg viewBox="0 0 24 24"><defs><linearGradient id="g"/></defs></svg>', 240)).toBeNull();
  });
});