import { describe, it, expect } from 'vitest';
import type { LabelObjectBase } from '../types/LabelObject';
import { line, lineDashPattern, type LineProps } from './line';

function leaf(extra: Partial<LineProps> = {}, x = 40, y = 60): LabelObjectBase & { type: 'line'; props: LineProps } {
  return {
    id: 'line-1',
    type: 'line',
    x,
    y,
    props: {
      angle: 0,
      length: 100,
      thickness: 4,
      color: 'B',
      ...extra,
    },
  } as LabelObjectBase & { type: 'line'; props: LineProps };
}

const zpl = (obj: ReturnType<typeof leaf>): string => line.toZPL(obj);

describe('line stroke patterns', () => {
  it('solid lines have no dash pattern and keep the original single field', () => {
    expect(lineDashPattern({ thickness: 4 })).toBeNull();
    expect(lineDashPattern({ thickness: 4, lineStyle: 'solid' })).toBeNull();
    const out = zpl(leaf());
    expect(out).toContain('^GB100,4,4,B,0^FS');
    expect(out.match(/\^FS/g)).toHaveLength(1);
  });

  it('dashed/dotted defaults scale with thickness and can be overridden', () => {
    expect(lineDashPattern({ thickness: 4, lineStyle: 'dashed' })).toEqual({ dash: 12, gap: 8 });
    expect(lineDashPattern({ thickness: 4, lineStyle: 'dotted' })).toEqual({ dash: 4, gap: 8 });
    expect(lineDashPattern({ thickness: 4, lineStyle: 'dashed', dashLength: 20, gapLength: 5 })).toEqual({ dash: 20, gap: 5 });
    expect(lineDashPattern({ thickness: 4, lineStyle: 'dotted', dashLength: 1, gapLength: 1 })).toEqual({ dash: 1, gap: 1 });
  });

  it('splits a horizontal dashed line into native ^GB segments at the right positions', () => {
    const out = zpl(leaf({ lineStyle: 'dashed', dashLength: 12, gapLength: 8 }));
    expect(out).toContain('^FO40,60^GB12,4,4,B,0^FS');
    expect(out).toContain('^FO60,60^GB12,4,4,B,0^FS');
    expect(out).toContain('^FO80,60^GB12,4,4,B,0^FS');
    expect(out).toContain('^FO100,60^GB12,4,4,B,0^FS');
    // Last dash is clipped to the remaining 20 dots: starts at 80+20=100, length 20? No:
    // length 100, starts 0,20,40,60,80 -> final start 80, remaining 20 >= dash 12.
    expect(out.match(/\^FS/g)).toHaveLength(5);
    expect(out).not.toContain('^GB100,');
  });

  it('clips the trailing dash to the line length', () => {
    const out = zpl(leaf({ length: 50, lineStyle: 'dashed', dashLength: 12, gapLength: 8 }));
    // starts 0,20,40; last dash clipped to 10 dots.
    expect(out).toContain('^FO80,60^GB10,4,4,B,0^FS');
    expect(out.match(/\^FS/g)).toHaveLength(3);
  });

  it('keeps reverse wrapping on every dashed segment', () => {
    const out = zpl(leaf({ reverse: true, lineStyle: 'dotted', dashLength: 4, gapLength: 6 }));
    const segs = out.match(/\^LRY\^FO[^^]+\^GB/g) ?? [];
    expect(segs.length).toBe(10);
    expect(out.match(/\^LRN/g)).toHaveLength(10);
  });

  it('diagonal dashed lines emit segmented ^GD fields', () => {
    const out = zpl(leaf({ angle: 45, lineStyle: 'dashed', dashLength: 10, gapLength: 10 }));
    expect(out).toContain('^GD');
    expect(out).not.toContain('^GB');
    expect(out.match(/\^FS/g)).toHaveLength(5);
  });

  it('falls back to a single solid field when a pattern would explode the ZPL stream', () => {
    const out = zpl(leaf({ length: 32000, lineStyle: 'dotted', dashLength: 1, gapLength: 1 }));
    expect(out).toContain('^GB32000,4,4,B,0^FS');
    expect(out.match(/\^FS/g)).toHaveLength(1);
  });
});