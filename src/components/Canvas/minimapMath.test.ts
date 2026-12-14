import { describe, it, expect } from 'vitest';
import {
  clipToContent,
  contentFits,
  minimapLayout,
  panToContentPoint,
  viewportInContent,
} from './minimapMath';

describe('minimapLayout', () => {
  it('fits a wide label to the box width', () => {
    const { size, scale } = minimapLayout({ w: 800, h: 400 }, { w: 160, h: 120 });
    expect(scale).toBeCloseTo(0.2);
    expect(size).toEqual({ w: 160, h: 80 });
  });

  it('fits a tall label to the box height', () => {
    const { size, scale } = minimapLayout({ w: 200, h: 600 }, { w: 160, h: 120 });
    expect(scale).toBeCloseTo(0.2);
    expect(size).toEqual({ w: 40, h: 120 });
  });

  it('degrades to zero on an empty box', () => {
    expect(minimapLayout({ w: 0, h: 0 }, { w: 160, h: 120 })).toEqual({ size: { w: 0, h: 0 }, scale: 0 });
  });
});

describe('viewportInContent', () => {
  it('centres the viewport on the content at pan 0', () => {
    const view = viewportInContent({ w: 400, h: 200 }, { w: 200, h: 100 }, { x: 0, y: 0 });
    expect(view).toEqual({ x: 100, y: 50, w: 200, h: 100 });
  });

  it('moves the window opposite to the content as it is panned right', () => {
    const view = viewportInContent({ w: 400, h: 200 }, { w: 200, h: 100 }, { x: 50, y: 0 });
    expect(view.x).toBe(50);
  });

  it('a zoomed-out content is smaller than the window, so the rect starts negative', () => {
    const view = viewportInContent({ w: 100, h: 50 }, { w: 200, h: 100 }, { x: 0, y: 0 });
    expect(view.x).toBe(-50);
    expect(view.y).toBe(-25);
  });
});

describe('clipToContent', () => {
  it('keeps the overlapping part', () => {
    expect(clipToContent({ x: -50, y: -25, w: 200, h: 100 }, { w: 100, h: 50 })).toEqual({
      x: 0,
      y: 0,
      w: 100,
      h: 50,
    });
  });

  it('returns null when nothing overlaps', () => {
    expect(clipToContent({ x: 500, y: 500, w: 10, h: 10 }, { w: 100, h: 50 })).toBeNull();
  });
});

describe('panToContentPoint', () => {
  it('puts the content centre under the middle when panning to it', () => {
    expect(panToContentPoint({ w: 400, h: 200 }, 200, 100)).toEqual({ x: 0, y: 0 });
  });

  it('pans left to bring a right-edge point into view', () => {
    expect(panToContentPoint({ w: 400, h: 200 }, 400, 100)).toEqual({ x: -200, y: 0 });
  });

  it('and the inverse viewport puts that point at the window centre', () => {
    const content = { w: 400, h: 200 };
    const container = { w: 200, h: 100 };
    const pan = panToContentPoint(content, 300, 50);
    const view = viewportInContent(content, container, pan);
    expect(view.x + view.w / 2).toBeCloseTo(300);
    expect(view.y + view.h / 2).toBeCloseTo(50);
  });
});

describe('contentFits', () => {
  it('is true when the content is inside the window', () => {
    expect(contentFits({ w: 100, h: 50 }, { w: 200, h: 100 })).toBe(true);
  });

  it('is false when either axis overflows', () => {
    expect(contentFits({ w: 300, h: 50 }, { w: 200, h: 100 })).toBe(false);
  });
});
