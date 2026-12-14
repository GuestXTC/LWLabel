/**
 * Pure SVG import for the `vector` object. Extracts line-art from an SVG and
 * normalises it onto the 24×24 grid the vector rasteriser expects, so an
 * imported icon stays crisp, re-strokeable and recolourable exactly like a
 * built-in library icon. No DOM; everything is string/number math.
 */

export interface ViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

const DEFAULT_VIEW_BOX: ViewBox = { minX: 0, minY: 0, width: 24, height: 24 };

/** Reads viewBox; falls back to width/height, then the 24 grid. */
export function parseViewBox(svg: string): ViewBox {
  const vb = /<svg[^>]*\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svg);
  if (vb) {
    const parts = (vb[1] ?? '').trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && (parts[2] ?? 0) > 0 && (parts[3] ?? 0) > 0) {
      return { minX: parts[0] ?? 0, minY: parts[1] ?? 0, width: parts[2] ?? 24, height: parts[3] ?? 24 };
    }
  }
  const w = Number(/<svg[^>]*\bwidth\s*=\s*["']?([\d.]+)/i.exec(svg)?.[1]);
  const h = Number(/<svg[^>]*\bheight\s*=\s*["']?([\d.]+)/i.exec(svg)?.[1]);
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return { minX: 0, minY: 0, width: w, height: h };
  return DEFAULT_VIEW_BOX;
}

/** Splits path data into command letters and numeric tokens, keeping order. */
function tokenize(d: string): (string | number)[] {
  const tokens: (string | number)[] = [];
  const re = /[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) tokens.push(/[A-Za-z]/.test(m[0]) ? m[0] : Number(m[0]));
  return tokens;
}

const ARG_COUNT: Record<string, number> = {
  M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0,
};

const fmt = (n: number): string => {
  const rounded = Math.round(n * 1000) / 1000;
  return String(rounded);
};

/** Applies scale + offset to every coordinate in one path string, preserving
 *  command letters and arc flags. Relative commands use the same scale with no
 *  offset (their deltas only scale). */
export function transformPath(d: string, scaleX: number, scaleY: number, offX: number, offY: number): string {
  const tokens = tokenize(d);
  const out: string[] = [];
  let letter: string;
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (typeof token === 'string') {
      letter = token.toUpperCase();
      out.push(token);
      i++;
      if (letter === 'Z') continue;
      const count = ARG_COUNT[letter] ?? 0;
      const args = tokens.slice(i, i + count);
      i += count;
      const relative = token === token.toLowerCase();
      const sx = relative ? 0 : offX;
      const sy = relative ? 0 : offY;
      if (letter === 'A') {
        // rx, ry, rotation, large-flag, sweep-flag, x, y
        const [rx, ry, rot, large, sweep, x, y] = args as number[];
        out.push(
          fmt((rx ?? 0) * scaleX), fmt((ry ?? 0) * scaleY), fmt(rot ?? 0),
          String(large ?? 0), String(sweep ?? 0),
          fmt((x ?? 0) * scaleX + sx), fmt((y ?? 0) * scaleY + sy),
        );
      } else if (letter === 'H') {
        out.push(fmt((args[0] as number) * scaleX + sx));
      } else if (letter === 'V') {
        out.push(fmt((args[0] as number) * scaleY + sy));
      } else {
        out.push(...(args as number[]).map((n, k) => fmt(n * (k % 2 === 0 ? scaleX : scaleY) + (k % 2 === 0 ? sx : sy))));
      }
    } else {
      i++;
    }
  }
  return out.join(' ');
}

/** Unescapes XML entities and normalises quotes inside an attribute value. */
function clean(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Converts line/polyline/polygon elements to equivalent path data. */
function primitivePaths(svg: string): string[] {
  const out: string[] = [];
  const lineRe = /<line\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = lineRe.exec(svg))) {
    const tag = m[0] ?? '';
    const x1 = /\bx1\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '0';
    const y1 = /\by1\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '0';
    const x2 = /\bx2\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '0';
    const y2 = /\by2\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '0';
    out.push(`M${x1} ${y1} L${x2} ${y2}`);
  }
  const polyRe = /<poly(?:line|gon)\b[^>]*\bpoints\s*=\s*["']([^"']*)["'][^>]*>/gi;
  while ((m = polyRe.exec(svg))) {
    const closed = /<polygon/i.test(m[0] ?? '');
    out.push(`M${(m[1] ?? '').trim()}${closed ? ' Z' : ''}`);
  }
  return out;
}

/** Extracts every stroked path, normalised onto the 24×24 grid, joined into one
 *  path string the vector object can carry. Returns '' when no line-art exists. */
export function svgToVectorPath(svg: string): string {
  const vb = parseViewBox(svg);
  const scaleX = 24 / vb.width;
  const scaleY = 24 / vb.height;
  const offX = -vb.minX * scaleX;
  const offY = -vb.minY * scaleY;

  const raw: string[] = [];
  const pathRe = /<path\b[^>]*\bd\s*=\s*["']([^"']*)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = pathRe.exec(svg))) raw.push(clean(m[1] ?? ''));
  raw.push(...primitivePaths(svg));

  return raw
    .map((d) => transformPath(d, scaleX, scaleY, offX, offY))
    .filter((d) => d.trim() !== '')
    .join(' ');
}
