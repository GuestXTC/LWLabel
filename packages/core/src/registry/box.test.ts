import { describe, it, expect } from 'vitest';
import type { LabelObjectBase } from '../types/LabelObject';
import { box, boxEdgeWidths, hasIndependentBoxEdges, type BoxProps } from './box';

function leaf(extra: Partial<BoxProps> = {}): LabelObjectBase & { type: 'box'; props: BoxProps } {
  return {
    id: 'box-1',
    type: 'box',
    x: 20,
    y: 30,
    props: {
      width: 200,
      height: 100,
      thickness: 3,
      filled: false,
      color: 'B',
      rounding: 0,
      ...extra,
    },
  } as LabelObjectBase & { type: 'box'; props: BoxProps };
}

const zpl = (obj: ReturnType<typeof leaf>): string => box.toZPL(obj);

describe('box per-side border widths', () => {
  it('uniform boxes keep the single ^GB field', () => {
    expect(hasIndependentBoxEdges({})).toBe(false);
    const out = zpl(leaf());
    expect(out).toBe('^FO20,30^GB200,100,3,B,0^FS');
  });

  it('resolves absent sides from thickness and allows 0 to hide a side', () => {
    expect(boxEdgeWidths({ thickness: 3 })).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
    expect(boxEdgeWidths({ thickness: 3, edgeTop: 6, edgeBottom: 0 })).toEqual({ top: 6, right: 3, bottom: 0, left: 3 });
  });

  it('emits four solid native ^GB bars with per-side thickness', () => {
    const out = zpl(leaf({ edgeTop: 6, edgeRight: 4, edgeBottom: 2, edgeLeft: 1 }));
    expect(out).toContain('^FO20,30^GB200,6,6,B,0^FS');
    expect(out).toContain('^FO20,128^GB200,2,2,B,0^FS');
    // Vertical bars size their thickness as width and height as length.
    expect(out).toContain('^FO20,30^GB1,100,1,B,0^FS');
    expect(out).toContain('^FO216,30^GB4,100,4,B,0^FS');
    expect(out.match(/\^FS/g)).toHaveLength(4);
    expect(out).not.toContain('^GB200,100,3');
  });

  it('a zero side is omitted entirely', () => {
    const out = zpl(leaf({ edgeTop: 5, edgeBottom: 0, edgeLeft: 0, edgeRight: 0 }));
    expect(out).toBe('^FO20,30^GB200,5,5,B,0^FS');
  });

  it('filled boxes ignore per-side overrides and stay one solid field', () => {
    const out = zpl(leaf({ filled: true, edgeTop: 6, edgeLeft: 1 }));
    expect(out).toBe('^FO20,30^GB200,100,100,B,0^FS');
  });

  it('wraps all per-side bars in ^LRY/^LRN when reversed', () => {
    const out = zpl(leaf({ reverse: true, edgeTop: 4, edgeRight: 0, edgeBottom: 0, edgeLeft: 0 }));
    expect(out.match(/^\^LRY/)).not.toBeNull();
    expect(out.match(/\^LRN$/)).not.toBeNull();
    expect(out).toContain('^FO20,30^GB200,4,4,B,0^FS');
  });
});