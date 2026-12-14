/**
 * Geometry for the canvas navigator ("minimap"). Pure so the mapping between
 * the on-screen viewport and the label can be tested without Konva.
 */

export interface Size {
  w: number;
  h: number;
}

/** Fit `content` inside `box` keeping the aspect ratio; `scale` is box px per content px. */
export function minimapLayout(content: Size, box: Size): { size: Size; scale: number } {
  if (content.w <= 0 || content.h <= 0 || box.w <= 0 || box.h <= 0) {
    return { size: { w: 0, h: 0 }, scale: 0 };
  }
  const scale = Math.min(box.w / content.w, box.h / content.h);
  return { size: { w: content.w * scale, h: content.h * scale }, scale };
}

/**
 * The part of the content currently on screen, in content pixels. The canvas
 * centres the content and then offsets it by the pan, so the top-left visible
 * content point is `content/2 - container/2 - pan`.
 */
export function viewportInContent(
  content: Size,
  container: Size,
  pan: { x: number; y: number },
): { x: number; y: number; w: number; h: number } {
  return {
    x: content.w / 2 - container.w / 2 - pan.x,
    y: content.h / 2 - container.h / 2 - pan.y,
    w: container.w,
    h: container.h,
  };
}

/** Clip a rect to the content bounds; null when nothing overlaps. */
export function clipToContent(
  rect: { x: number; y: number; w: number; h: number },
  content: Size,
): { x: number; y: number; w: number; h: number } | null {
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);
  const right = Math.min(content.w, rect.x + rect.w);
  const bottom = Math.min(content.h, rect.y + rect.h);
  if (right <= x || bottom <= y) return null;
  return { x, y, w: right - x, h: bottom - y };
}

/** Pan that brings content point (px, py) to the middle of the viewport. */
export function panToContentPoint(content: Size, px: number, py: number): { x: number; y: number } {
  return { x: content.w / 2 - px, y: content.h / 2 - py };
}

/** True when the whole content already fits, so the navigator has nothing to say. */
export function contentFits(content: Size, container: Size): boolean {
  return content.w <= container.w + 0.5 && content.h <= container.h + 0.5;
}
