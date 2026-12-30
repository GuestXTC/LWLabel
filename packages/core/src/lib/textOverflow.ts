import { blockLineWidthDots, wrapBlockLines } from './zebraTextLayout';

export const TEXT_ANCHOR9_VALUES = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'] as const;
export type TextAnchor9 = (typeof TEXT_ANCHOR9_VALUES)[number];

export const TEXT_OVERFLOW_STRATEGIES = ['clip', 'ellipsis', 'shrink'] as const;
export type TextOverflowStrategy = (typeof TEXT_OVERFLOW_STRATEGIES)[number];

/** `#67` Replaces a custom line-break delimiter (e.g. `|` or `;`) with LF so
 *  both ^FB wrapping and canvas wrapping see hard line breaks. No-op when unset. */
export function applyLineBreakChar(content: string, delim?: string): string {
  if (!delim || delim.length === 0) return content;
  if (delim === '\n') return content;
  return content.split(delim).join('\n');
}

export interface TextOverflowInput {
  content: string;
  blockWidth: number;
  maxLines: number;
  fontHeight: number;
  fontWidth: number;
  fontId?: string;
  strategy?: TextOverflowStrategy;
  lineSpacing?: number;
}

/** `#66` Resolves max-lines overflow deterministically for both emit and preview:
 *  - clip (default): returns input unchanged (ZPL firmware clips at blockLines);
 *  - ellipsis: truncates wrapped lines to `maxLines`, fitting `...` onto the last line;
 *  - shrink: steps fontHeight down to 6 dots until content fits `maxLines`. */
export function resolveTextOverflow(input: TextOverflowInput): { content: string; fontHeight: number; changed: boolean } {
  const strategy = input.strategy ?? 'clip';
  if (strategy === 'clip' || input.blockWidth <= 0) {
    return { content: input.content, fontHeight: input.fontHeight, changed: false };
  }
  const maxLines = Math.max(1, Math.min(99, Math.trunc(input.maxLines || 1)));
  const measureAt = (h: number, line: string) =>
    blockLineWidthDots(line, h, input.fontWidth, input.fontId);

  if (strategy === 'ellipsis') {
    const lines = wrapBlockLines(input.content, input.blockWidth, (l) => measureAt(input.fontHeight, l));
    if (lines.length <= maxLines) {
      const wrapped = lines.join('\n');
      return { content: wrapped, fontHeight: input.fontHeight, changed: wrapped !== input.content };
    }
    const kept = lines.slice(0, maxLines);
    const lastIdx = kept.length - 1;
    let last = kept[lastIdx] ?? '';
    while (last.length > 0 && measureAt(input.fontHeight, `${last}...`) > input.blockWidth) {
      last = last.slice(0, -1);
    }
    kept[lastIdx] = `${last}...`;
    return { content: kept.join('\n'), fontHeight: input.fontHeight, changed: true };
  }

  // shrink
  for (let h = input.fontHeight; h >= 6; h -= 1) {
    const lines = wrapBlockLines(input.content, input.blockWidth, (l) => measureAt(h, l));
    if (lines.length <= maxLines) {
      return { content: input.content, fontHeight: h, changed: h !== input.fontHeight };
    }
  }
  return { content: input.content, fontHeight: 6, changed: true };
}

/** `#81` 9-grid anchor fractions relative to the block's top-left box. */
export function anchor9Fractions(anchor: TextAnchor9): { fx: number; fy: number } {
  const row = anchor[0] as 't' | 'm' | 'b';
  const col = anchor[1] as 'l' | 'c' | 'r';
  const fx = col === 'l' ? 0 : col === 'c' ? 0.5 : 1;
  const fy = row === 't' ? 0 : row === 'm' ? 0.5 : 1;
  return { fx, fy };
}

/** Returns model top-left `(x, y)` shifted so the chosen 9-grid point of the
 *  footprint box lands on the original `(x, y)` reference coordinate. */
export function applyTextAnchor9Origin(
  x: number,
  y: number,
  boxWidthDots: number,
  boxHeightDots: number,
  anchor?: TextAnchor9,
): { x: number; y: number } {
  if (!anchor) return { x, y };
  const { fx, fy } = anchor9Fractions(anchor);
  return {
    x: Math.round(x - boxWidthDots * fx),
    y: Math.round(y - boxHeightDots * fy),
  };
}

/** Top-left `(x, y)` for placing a box so its chosen 9-grid anchor point sits at `(targetX, targetY)`. */
export function placeBoxByAnchor9(
  targetX: number,
  targetY: number,
  boxWidthDots: number,
  boxHeightDots: number,
  anchor: TextAnchor9,
): { x: number; y: number } {
  return applyTextAnchor9Origin(targetX, targetY, boxWidthDots, boxHeightDots, anchor);
}
