/**
 * Pure geometry for arc (path) text. No DOM: given the arc parameters and an
 * optional glyph-width measure, returns each glyph's centre and rotation plus
 * the local-frame bounding box. Shared by the Konva render, the browser
 * rasterizer and object bounds so the three never drift.
 */

export type GlyphMeasure = (ch: string, fontHeight: number) => number;

/** Fallback width when no measure is supplied (headless bounds): a fixed
 *  advance relative to the font height. */
export function defaultGlyphWidth(fontHeight: number, fontWidth?: number): number {
  return fontWidth && fontWidth > 0 ? fontWidth : Math.max(1, fontHeight * 0.6);
}

export interface PathTextShape {
  content: string;
  fontHeight: number;
  fontWidth?: number;
  radius: number;
  centerX: number;
  centerY: number;
  /** Degrees, measured clockwise from the +x axis in (y-down) dot coordinates. */
  startAngle: number;
  clockwise: boolean;
}

export interface PositionedGlyph {
  ch: string;
  /** Glyph centre in the local frame. */
  x: number;
  y: number;
  /** Rotation in degrees that aligns the glyph baseline with the tangent. */
  angle: number;
  width: number;
}

export interface PathTextBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PathTextLayout {
  glyphs: PositionedGlyph[];
  bounds: PathTextBounds;
}

const DEG = Math.PI / 180;

/** Lays code points (including spaces) out along the arc. Each glyph advances
 *  by its measured width, centred on the arc so spacing stays even. */
export function layoutPathText(shape: PathTextShape, measure?: GlyphMeasure): PathTextLayout {
  const chars = Array.from(shape.content);
  const dir = shape.clockwise ? 1 : -1;
  const r = Math.max(1, shape.radius);
  let theta = shape.startAngle;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const glyphs: PositionedGlyph[] = chars.map((ch) => {
    const w = measure ? measure(ch, shape.fontHeight) : defaultGlyphWidth(shape.fontHeight, shape.fontWidth);
    const arc = w / r;
    // Centre the glyph on the arc: move half an advance before placing.
    theta += (dir * arc) / 2;
    const rad = theta * DEG;
    const x = shape.centerX + r * Math.cos(rad);
    const y = shape.centerY + r * Math.sin(rad);
    // Baseline follows the tangent; reversed traversal flips so glyphs stay readable.
    const angle = shape.clockwise ? theta + 90 : theta - 90;
    theta += (dir * arc) / 2;

    const half = Math.max(w / 2, shape.fontHeight / 2);
    minX = Math.min(minX, x - half);
    minY = Math.min(minY, y - half);
    maxX = Math.max(maxX, x + half);
    maxY = Math.max(maxY, y + half);
    return { ch, x, y, angle, width: w };
  });

  if (glyphs.length === 0) {
    return {
      glyphs: [],
      bounds: { x: shape.centerX, y: shape.centerY, width: 1, height: 1 },
    };
  }
  return {
    glyphs,
    bounds: {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
  };
}
