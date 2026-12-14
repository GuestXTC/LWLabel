import { describe, expect, it } from 'vitest';
import type { LabelObject } from '../types/Group';
import { autoLabelLengthDots, contentExtentDots, resolveBottomAnchors } from './autoLength';
import type { BoundingBoxDots } from './objectBounds';

const box = (x: number, y: number, width: number, height: number): BoundingBoxDots => ({ x, y, width, height });
const leaf = (id: string, y: number, extra: Partial<LabelObject> = {}): LabelObject =>
  ({ id, type: 'box', x: 0, y, ...extra }) as LabelObject;

describe('contentExtentDots', () => {
  it('returns the lowest bottom edge', () => {
    const objs = [leaf('a', 10), leaf('b', 40)];
    const bounds = new Map<string, BoundingBoxDots>([
      ['a', box(0, 10, 5, 20)],
      ['b', box(0, 40, 5, 30)],
    ]);
    const boundsOf = (o: LabelObject) => bounds.get(o.id) ?? box(0, 0, 0, 0);
    expect(contentExtentDots(objs, boundsOf)).toBe(70);
  });

  it('ignores objects excluded from export', () => {
    const objs = [leaf('a', 10), leaf('b', 40, { includeInExport: false })];
    const bounds = new Map<string, BoundingBoxDots>([
      ['a', box(0, 10, 5, 20)],
      ['b', box(0, 40, 5, 30)],
    ]);
    const boundsOf = (o: LabelObject) => bounds.get(o.id) ?? box(0, 0, 0, 0);
    expect(contentExtentDots(objs, boundsOf)).toBe(30);
  });

  it('is 0 for an empty page', () => {
    expect(contentExtentDots([], () => box(0, 0, 0, 0))).toBe(0);
  });
});

describe('autoLabelLengthDots', () => {
  it('adds the bottom margin and rounds', () => {
    const objs = [leaf('a', 10)];
    const boundsOf = () => box(0, 10, 5, 20.4);
    expect(autoLabelLengthDots(objs, 3.2, boundsOf)).toBe(34);
  });

  it('never returns less than 1', () => {
    expect(autoLabelLengthDots([], 0, () => box(0, 0, 0, 0))).toBe(1);
  });
});

describe('resolveBottomAnchors', () => {
  const boundsOf = (o: LabelObject) =>
    o.id === 'a' ? box(0, 10, 5, 20) : box(0, 40, 5, 10);

  it('repositions bottom-anchored objects keeping their gap', () => {
    const objs = [leaf('a', 10), leaf('b', 40, { verticalAnchor: 'bottom', bottomGapDots: 6 })];
    const next = resolveBottomAnchors(objs, 100, boundsOf);
    expect(next).not.toBe(objs);
    const moved = next[1];
    expect(moved?.y).toBe(84);
  });

  it('returns identity when nothing moves', () => {
    const objs = [leaf('a', 10), leaf('b', 40, { verticalAnchor: 'bottom', bottomGapDots: 50 })];
    // length 100, height 10, gap 50 -> y = 40 which equals current y
    expect(resolveBottomAnchors(objs, 100, boundsOf)).toBe(objs);
  });

  it('leaves groups and top-anchored objects untouched', () => {
    const group = { ...leaf('g', 5), type: 'group' } as LabelObject;
    const objs = [leaf('a', 10), group];
    expect(resolveBottomAnchors(objs, 100, boundsOf)).toBe(objs);
  });
});
