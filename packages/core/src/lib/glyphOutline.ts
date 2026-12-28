/**
 * Minimal TrueType (glyf) outline reader + text → SVG path builder, used by
 * the "text to outlines" action: it turns a text object into a filled vector
 * path on the icon 24-grid, so the label no longer depends on the printer
 * having the font (the glyphs print as ^GFA dots).
 *
 * Supported: TrueType `glyf` simple + composite glyphs, `cmap` formats 4
 * (BMP) and 12, `hmtx`/`hhea`/`head`/`loca`/`maxp`. CFF/OpenType-PS fonts are
 * rejected with a readable error (bundled label fonts are TrueType).
 */

export interface OutlinePoint {
  x: number;
  y: number;
  on: boolean;
}

export interface OutlineContour {
  points: OutlinePoint[];
}

export interface ParsedFont {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  numGlyphs: number;
  glyphIndex(codePoint: number): number;
  advanceWidth(glyphId: number): number;
  contours(glyphId: number): OutlineContour[];
}

export class FontParseError extends Error {}

export function parseTtf(input: ArrayBuffer | Uint8Array): ParsedFont {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 12) throw new FontParseError("font-too-small");
  const sfnt = view.getUint32(0);
  // 0x00010000 = TrueType outlines; 'true' also TrueType; 'OTTO' = CFF.
  if (sfnt === 0x4f54544f) throw new FontParseError("cff-outlines-unsupported");
  const numTables = view.getUint16(4);
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const p = 12 + i * 16;
    const tag = String.fromCharCode(
      view.getUint8(p),
      view.getUint8(p + 1),
      view.getUint8(p + 2),
      view.getUint8(p + 3),
    );
    tables.set(tag, { offset: view.getUint32(p + 8), length: view.getUint32(p + 12) });
  }
  const need = (tag: string) => {
    const t = tables.get(tag);
    if (!t) throw new FontParseError(`missing-table-${tag}`);
    return t;
  };
  const head = need("head");
  const maxp = need("maxp");
  const hhea = need("hhea");
  const hmtx = need("hmtx");
  const loca = need("loca");
  const glyf = need("glyf");
  const cmap = need("cmap");

  const unitsPerEm = view.getUint16(head.offset + 18) || 1000;
  const indexToLocFormat = view.getInt16(head.offset + 50);
  const numGlyphs = view.getUint16(maxp.offset + 4);
  const ascender = view.getInt16(hhea.offset + 4);
  const descender = view.getInt16(hhea.offset + 6);
  const numberOfHMetrics = Math.max(1, view.getUint16(hhea.offset + 34));

  const advanceWidth = (gid: number): number => {
    const idx = Math.min(Math.max(0, gid), numberOfHMetrics - 1);
    return view.getUint16(hmtx.offset + idx * 4);
  };

  const locaOffset = (gid: number): number =>
    indexToLocFormat === 0
      ? view.getUint16(loca.offset + gid * 2) * 2
      : view.getUint32(loca.offset + gid * 4);

  const cmapLookup = buildCmap(view, cmap.offset);

  const glyphCache = new Map<number, OutlineContour[]>();
  const readGlyph = (gid: number, depth: number): OutlineContour[] => {
    const cached = glyphCache.get(gid);
    if (cached && depth === 0) return cached;
    if (gid < 0 || gid >= numGlyphs || depth > 6) return [];
    const start = locaOffset(gid);
    const end = locaOffset(gid + 1);
    if (end <= start) return [];
    const base = glyf.offset + start;
    const numberOfContours = view.getInt16(base);
    let p = base + 10;
    const out: OutlineContour[] = [];
    if (numberOfContours >= 0) {
      const endPts: number[] = [];
      for (let i = 0; i < numberOfContours; i++) endPts.push(view.getUint16(p + i * 2));
      p += numberOfContours * 2;
      p += 2 + view.getUint16(p); // instructions
      const numPoints = numberOfContours === 0 ? 0 : (endPts[numberOfContours - 1] ?? -1) + 1;
      const flags: number[] = [];
      while (flags.length < numPoints && p < glyf.offset + end) {
        const f = view.getUint8(p++);
        flags.push(f);
        if (f & 8) {
          const rep = view.getUint8(p++);
          for (let r = 0; r < rep && flags.length < numPoints; r++) flags.push(f);
        }
      }
      const xs: number[] = [];
      let x = 0;
      for (let i = 0; i < numPoints; i++) {
        const f = flags[i] ?? 0;
        if (f & 2) {
          const b = view.getUint8(p++);
          x += f & 16 ? b : -b;
        } else if (!(f & 16)) {
          x += view.getInt16(p);
          p += 2;
        }
        xs.push(x);
      }
      const ys: number[] = [];
      let y = 0;
      for (let i = 0; i < numPoints; i++) {
        const f = flags[i] ?? 0;
        if (f & 4) {
          const b = view.getUint8(p++);
          y += f & 32 ? b : -b;
        } else if (!(f & 32)) {
          y += view.getInt16(p);
          p += 2;
        }
        ys.push(y);
      }
      let startPt = 0;
      for (let c = 0; c < numberOfContours; c++) {
        const endPt = endPts[c] ?? -1;
        const pts: OutlinePoint[] = [];
        for (let i = startPt; i <= endPt; i++) {
          pts.push({ x: xs[i] ?? 0, y: ys[i] ?? 0, on: ((flags[i] ?? 0) & 1) === 1 });
        }
        out.push({ points: pts });
        startPt = endPt + 1;
      }
    } else {
      // Composite glyph: walk component records, transform + recurse.
      for (let guard = 0; guard < 32; guard++) {
        if (p + 4 > glyf.offset + end) break;
        const flags = view.getUint16(p);
        const gidx = view.getUint16(p + 2);
        p += 4;
        let arg1: number;
        let arg2: number;
        if (flags & 1) {
          arg1 = view.getInt16(p);
          arg2 = view.getInt16(p + 2);
          p += 4;
        } else {
          arg1 = view.getInt8(p);
          arg2 = view.getInt8(p + 1);
          p += 2;
        }
        let a = 1;
        let b = 0;
        let c = 0;
        let d = 1;
        if (flags & 8) {
          a = d = view.getInt16(p) / 16384;
          p += 2;
        } else if (flags & 0x40) {
          a = view.getInt16(p) / 16384;
          d = view.getInt16(p + 2) / 16384;
          p += 4;
        } else if (flags & 0x80) {
          a = view.getInt16(p) / 16384;
          b = view.getInt16(p + 2) / 16384;
          c = view.getInt16(p + 4) / 16384;
          d = view.getInt16(p + 6) / 16384;
          p += 8;
        }
        const dx = flags & 2 ? arg1 : 0;
        const dy = flags & 2 ? arg2 : 0;
        const sub = readGlyph(gidx, depth + 1);
        for (const contour of sub) {
          out.push({
            points: contour.points.map((pt) => ({
              x: a * pt.x + c * pt.y + dx,
              y: b * pt.x + d * pt.y + dy,
              on: pt.on,
            })),
          });
        }
        if (!(flags & 0x20)) break;
      }
    }
    if (depth === 0) glyphCache.set(gid, out);
    return out;
  };

  return {
    unitsPerEm,
    ascender,
    descender,
    numGlyphs,
    glyphIndex: cmapLookup,
    advanceWidth,
    contours: (gid) => readGlyph(gid, 0),
  };
}

function buildCmap(view: DataView, cmapOffset: number): (codePoint: number) => number {
  const numTables = view.getUint16(cmapOffset + 2);
  let fmt12: number | null = null;
  let fmt4: number | null = null;
  for (let i = 0; i < numTables; i++) {
    const rec = cmapOffset + 4 + i * 8;
    const platform = view.getUint16(rec);
    const encoding = view.getUint16(rec + 2);
    const sub = cmapOffset + view.getUint32(rec + 4);
    const format = view.getUint16(sub);
    if (format === 12 && ((platform === 3 && encoding === 10) || platform === 0)) fmt12 ??= sub;
    if (format === 4 && ((platform === 3 && encoding === 1) || platform === 0)) fmt4 ??= sub;
  }
  const fmt12Lookup = (sub: number) => {
    const nGroups = view.getUint32(sub + 12);
    return (cp: number): number => {
      let lo = 0;
      let hi = nGroups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const g = sub + 16 + mid * 12;
        const start = view.getUint32(g);
        const end = view.getUint32(g + 4);
        if (cp < start) hi = mid - 1;
        else if (cp > end) lo = mid + 1;
        else return view.getUint32(g + 8) + (cp - start);
      }
      return 0;
    };
  };
  const fmt4Lookup = (sub: number) => {
    const segCount = view.getUint16(sub + 6) / 2;
    const endBase = sub + 14;
    const startBase = endBase + segCount * 2 + 2;
    const deltaBase = startBase + segCount * 2;
    const rangeBase = deltaBase + segCount * 2;
    return (cp: number): number => {
      if (cp > 0xffff) return 0;
      for (let i = 0; i < segCount; i++) {
        const end = view.getUint16(endBase + i * 2);
        if (cp > end) continue;
        const start = view.getUint16(startBase + i * 2);
        if (cp < start) return 0;
        const delta = view.getInt16(deltaBase + i * 2);
        const rangeOffset = view.getUint16(rangeBase + i * 2);
        if (rangeOffset === 0) return (cp + delta) & 0xffff;
        const glyphAddr = rangeBase + i * 2 + rangeOffset + (cp - start) * 2;
        if (glyphAddr + 2 > view.byteLength) return 0;
        const gid = view.getUint16(glyphAddr);
        return gid === 0 ? 0 : (gid + delta) & 0xffff;
      }
      return 0;
    };
  };
  if (fmt12 !== null) {
    const lookup12 = fmt12Lookup(fmt12);
    const lookup4 = fmt4 !== null ? fmt4Lookup(fmt4) : null;
    return (cp) => lookup12(cp) || (lookup4 ? lookup4(cp) : 0);
  }
  if (fmt4 !== null) return fmt4Lookup(fmt4);
  return () => 0;
}

/** Quadratic TTF contour → SVG path commands (M/L/Q/Z). `f` formats a number. */
export function contourToPath(points: readonly OutlinePoint[], f: (n: number) => string): string {
  const n = points.length;
  if (n === 0) return "";
  const firstOn = points.findIndex((p) => p.on);
  let startX: number;
  let startY: number;
  let i: number;
  let remaining: number;
  if (firstOn >= 0) {
    const s = points[firstOn] as OutlinePoint;
    startX = s.x;
    startY = s.y;
    i = (firstOn + 1) % n;
    remaining = n - 1;
  } else {
    const a = points[n - 1] as OutlinePoint;
    const b = points[0] as OutlinePoint;
    startX = (a.x + b.x) / 2;
    startY = (a.y + b.y) / 2;
    i = 0;
    remaining = n;
  }
  let d = `M${f(startX)} ${f(startY)}`;
  while (remaining > 0) {
    const p = points[i] as OutlinePoint;
    if (p.on) {
      d += `L${f(p.x)} ${f(p.y)}`;
      i = (i + 1) % n;
      remaining -= 1;
    } else {
      const nxt = points[(i + 1) % n] as OutlinePoint;
      if (nxt.on) {
        d += `Q${f(p.x)} ${f(p.y)} ${f(nxt.x)} ${f(nxt.y)}`;
        i = (i + 2) % n;
        remaining -= 2;
      } else {
        const mx = (p.x + nxt.x) / 2;
        const my = (p.y + nxt.y) / 2;
        d += `Q${f(p.x)} ${f(p.y)} ${f(mx)} ${f(my)}`;
        i = (i + 1) % n;
        remaining -= 1;
      }
    }
  }
  return `${d}Z`;
}

export interface TextOutlineOptions {
  /** Extra dots between lines (default 0 → line pitch is max(fontHeight, ascent-descent)). */
  lineGapDots?: number;
  /** Extra TrueType faces tried per character when the primary face has no
   *  glyph (for example the bundled CJK face for Chinese text set in a
   *  Latin-only font). Advances and baselines come from the face that draws
   *  each glyph. */
  fallbackFonts?: readonly ParsedFont[];
  /** ^A width in dots; when > 0 the glyphs stretch horizontally by
   *  fontWidthDots / fontHeight (same ratio the canvas uses). */
  fontWidthDots?: number;
}

export interface TextOutlineResult {
  /** SVG path on the 24×24 icon grid (filled, non-zero winding). */
  d: string;
  /** Upright footprint the path maps onto, in dots. */
  widthDots: number;
  heightDots: number;
  glyphCount: number;
  missingGlyphs: number;
  /** Distinct characters with no glyph in any face, in first-appearance order. */
  missingChars: string[];
}

/** Lay `text` out line by line and emit one SVG path on the 24-grid. */
export function textToOutlinePath(
  font: ParsedFont,
  text: string,
  fontHeightDots: number,
  opts: TextOutlineOptions = {},
): TextOutlineResult {
  const fontHeight = Math.max(1, Math.round(fontHeightDots));
  const chain = [font, ...(opts.fallbackFonts ?? [])];
  const scales = chain.map((f) => fontHeight / f.unitsPerEm);
  // A fallback face can be taller than the primary (CJK ascenders usually
  // are). Reserve the union so tall CJK glyphs never clip off the top grid.
  let ascent = 0;
  let descent = 0;
  chain.forEach((f, i) => {
    const s = scales[i] as number;
    ascent = Math.max(ascent, f.ascender * s);
    descent = Math.max(descent, Math.abs(f.descender) * s);
  });
  const linePitch = Math.max(fontHeight, ascent + descent) + Math.max(0, opts.lineGapDots ?? 0);
  const widthScale =
    opts.fontWidthDots && opts.fontWidthDots > 0 ? opts.fontWidthDots / fontHeight : 1;
  const lines = text.replace(/\r/g, "").split("\n");

  interface Placed {
    fontIndex: number;
    gid: number;
    penX: number;
    baselineY: number;
  }
  const placed: Placed[] = [];
  const missingChars: string[] = [];
  const missingSeen = new Set<string>();
  let maxWidth = 0;
  let glyphCount = 0;
  let missingGlyphs = 0;
  lines.forEach((line, li) => {
    let penX = 0;
    for (const ch of line) {
      const cp = ch.codePointAt(0) ?? 0;
      let fontIndex = -1;
      let gid = 0;
      for (let i = 0; i < chain.length; i++) {
        const candidate = (chain[i] as ParsedFont).glyphIndex(cp);
        if (candidate !== 0) {
          fontIndex = i;
          gid = candidate;
          break;
        }
      }
      const isBlank = ch === " " || ch === "\t";
      // Whitespace missing from every cmap still moves the pen like the
      // primary face's .notdef width (the historical behaviour).
      const advanceFont = fontIndex >= 0 ? (chain[fontIndex] as ParsedFont) : font;
      const advanceScale = fontIndex >= 0 ? (scales[fontIndex] as number) : (scales[0] as number);
      const adv =
        advanceFont.advanceWidth(fontIndex >= 0 ? gid : 0) * advanceScale * widthScale;
      if (fontIndex >= 0) {
        placed.push({ fontIndex, gid, penX, baselineY: li * linePitch + ascent });
        glyphCount += 1;
      } else if (!isBlank) {
        missingGlyphs += 1;
        if (!missingSeen.has(ch)) {
          missingSeen.add(ch);
          missingChars.push(ch);
        }
      }
      penX += adv;
    }
    maxWidth = Math.max(maxWidth, penX);
  });

  const widthDots = Math.max(1, Math.ceil(maxWidth));
  const heightDots = Math.max(1, Math.ceil(linePitch * Math.max(1, lines.length)));
  const gx = 24 / widthDots;
  const gy = 24 / heightDots;
  const fmt = (v: number) => String(Number(v.toFixed(3)));
  let d = "";
  for (const item of placed) {
    const scale = scales[item.fontIndex] as number;
    for (const contour of (chain[item.fontIndex] as ParsedFont).contours(item.gid)) {
      d += contourToPath(
        contour.points.map((pt) => ({
          x: (item.penX + pt.x * scale * widthScale) * gx,
          y: (item.baselineY - pt.y * scale) * gy,
          on: pt.on,
        })),
        fmt,
      );
    }
  }
  return { d, widthDots, heightDots, glyphCount, missingGlyphs, missingChars };
}