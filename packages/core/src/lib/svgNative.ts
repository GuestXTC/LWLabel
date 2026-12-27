/**
 * Converts a strict SVG subset into native ZPL-printable primitives (box,
 * ellipse, line) instead of rasterising it as a bitmap vector.
 *
 * Supported elements: <rect>, <line>, <circle>, <ellipse>, <polyline>,
 * <polygon>, and <path> made only of straight segments (M/L/H/V/Z, absolute or
 * relative). Any curve command, transform, <text>, <image>, <use>, gradient
 * fill, etc. makes the whole document fall back (return null) so callers can
 * keep the existing raster `vector` import — nothing is ever dropped silently.
 */

import { parseViewBox } from './svgImport';

export interface SvgNativeObject {
  type: 'box' | 'ellipse' | 'line';
  x: number;
  y: number;
  props: Record<string, unknown>;
}

export interface SvgNativeResult {
  width: number;
  height: number;
  objects: SvgNativeObject[];
}

interface Ctx {
  scale: number;
  minX: number;
  minY: number;
  out: SvgNativeObject[];
  tooMany: boolean;
}

const MAX_OBJECTS = 200;

function attr(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i');
  return re.exec(tag)?.[1];
}

function num(tag: string, name: string, fallback = 0): number {
  const raw = attr(tag, name);
  if (raw === undefined) return fallback;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

function decoded(v: string | undefined): string {
  return (v ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

const NON_INK = new Set(['none', 'transparent', '']);
const URL_REF = /^url\(/i;

interface Paint {
  stroke: string | undefined;
  fill: string | undefined;
  strokeWidth: number;
}

function strokeOf(tag: string, paint: Paint): { visible: boolean; width: number } {
  const s = (attr(tag, 'stroke') ?? paint.stroke ?? '').trim().toLowerCase();
  if (NON_INK.has(s) || URL_REF.test(s)) return { visible: false, width: 1 };
  const rawW = attr(tag, 'stroke-width');
  const w = rawW !== undefined ? Number.parseFloat(rawW) : paint.strokeWidth;
  return { visible: Number.isFinite(w) && w > 0, width: Number.isFinite(w) ? w : 1 };
}

function filledOf(tag: string, paint: Paint): boolean {
  const f = (attr(tag, 'fill') ?? paint.fill ?? '').trim().toLowerCase();
  if (NON_INK.has(f) || URL_REF.test(f)) return false;
  // SVG's default fill is black; line-art fonts and exporters explicitly set
  // fill="none" on the root or shape, which is respected here.
  return true;
}

function hidden(tag: string): boolean {
  if ((attr(tag, 'display') ?? '').trim().toLowerCase() === 'none') return true;
  if (num(tag, 'opacity', 1) === 0) return true;
  if ((attr(tag, 'visibility') ?? '').trim().toLowerCase() === 'hidden') return true;
  return false;
}

function thicknessPx(ctx: Ctx, w: number, min = 1): number {
  return Math.max(min, Math.round(w * ctx.scale));
}

function addBox(ctx: Ctx, x: number, y: number, w: number, h: number, thickness: number, filled: boolean, rounding = 0): void {
  const px = Math.round((x - ctx.minX) * ctx.scale);
  const py = Math.round((y - ctx.minY) * ctx.scale);
  const pw = Math.max(1, Math.round(w * ctx.scale));
  const ph = Math.max(1, Math.round(h * ctx.scale));
  ctx.out.push({
    type: 'box',
    x: px,
    y: py,
    props: { width: pw, height: ph, thickness: filled ? 1 : thickness, filled, color: 'B', rounding },
  });
  if (ctx.out.length > MAX_OBJECTS) ctx.tooMany = true;
}

function addEllipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, thickness: number, filled: boolean): void {
  const px = Math.round((cx - rx - ctx.minX) * ctx.scale);
  const py = Math.round((cy - ry - ctx.minY) * ctx.scale);
  const pw = Math.max(1, Math.round(rx * 2 * ctx.scale));
  const ph = Math.max(1, Math.round(ry * 2 * ctx.scale));
  ctx.out.push({
    type: 'ellipse',
    x: px,
    y: py,
    props: { width: pw, height: ph, thickness: filled ? 1 : thickness, filled, color: 'B' },
  });
  if (ctx.out.length > MAX_OBJECTS) ctx.tooMany = true;
}

function addSegment(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, thickness: number): void {
  const ax = Math.round((x1 - ctx.minX) * ctx.scale);
  const ay = Math.round((y1 - ctx.minY) * ctx.scale);
  const bx = Math.round((x2 - ctx.minX) * ctx.scale);
  const by = Math.round((y2 - ctx.minY) * ctx.scale);
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.round(Math.hypot(dx, dy));
  if (length < 1) return;
  let angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
  if (angle < 0) angle += 360;
  if (angle === 360) angle = 0;
  ctx.out.push({
    type: 'line',
    x: ax,
    y: ay,
    props: { angle, length, thickness, color: 'B' },
  });
  if (ctx.out.length > MAX_OBJECTS) ctx.tooMany = true;
}

/** Parses `M/L/H/V/Z` path data into polyline vertex lists. Returns null when a
 *  curve command or malformed number appears. */
interface Pt {
  x: number;
  y: number;
}

function parseLinearPath(d: string): { points: Pt[]; closed: boolean }[] | null {
  const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const subs: { points: Pt[]; closed: boolean }[] = [];
  // A state object keeps control-flow narrowing from pinning `cur` to null
  // across helper closures.
  const state: { cur: Pt | null; start: Pt | null } = { cur: null, start: null };
  let cmd = '';
  let i = 0;
  const next = (): number | null => {
    if (i >= tokens.length || /[A-Za-z]/.test(tokens[i] ?? '')) return null;
    const n = Number(tokens[i]);
    i++;
    return Number.isFinite(n) ? n : null;
  };
  const pushSeg = (x: number, y: number) => {
    if (!state.cur) return;
    if (x !== state.cur.x || y !== state.cur.y) {
      subs[subs.length - 1]?.points.push({ x, y });
    }
    state.cur = { x, y };
  };
  const pushSub = (x: number, y: number) => {
    subs.push({ points: [{ x, y }], closed: false });
    state.cur = { x, y };
    state.start = { x, y };
  };
  while (i < tokens.length) {
    const t = tokens[i] ?? '';
    if (/[A-Za-z]/.test(t)) {
      if (!/^[MmLlHhVvZz]$/.test(t)) return null;
      cmd = t;
      i++;
      if (/[Zz]/.test(cmd)) {
        const last = subs[subs.length - 1];
        if (last && state.start) {
          last.closed = true;
          state.cur = { x: state.start.x, y: state.start.y };
        }
        continue;
      }
      // Implicit repetition: after the first pair, M/m becomes L/l.
      if (/[Mm]/.test(cmd)) {
        const x = next();
        const y = next();
        if (x === null || y === null) return null;
        if (cmd === 'm' && state.cur) pushSub(state.cur.x + x, state.cur.y + y);
        else pushSub(x, y);
        cmd = cmd === 'm' ? 'l' : 'L';
      }
      continue;
    }
    const c = state.cur;
    if (!c) return null;
    if (cmd === 'M' || cmd === 'L' || cmd === 'm' || cmd === 'l') {
      const x = next();
      const y = next();
      if (x === null || y === null) return null;
      pushSeg(cmd === cmd.toLowerCase() ? c.x + x : x, cmd === cmd.toLowerCase() ? c.y + y : y);
    } else if (cmd === 'H' || cmd === 'h') {
      const x = next();
      if (x === null) return null;
      pushSeg(cmd === 'h' ? c.x + x : x, c.y);
    } else if (cmd === 'V' || cmd === 'v') {
      const y = next();
      if (y === null) return null;
      pushSeg(c.x, cmd === 'v' ? c.y + y : y);
    } else {
      return null;
    }
  }
  // Drop empty subs; a lone move has nothing to draw.
  return subs.filter((s) => s.points.length > 1);
}

function emitOutlineAndFill(
  ctx: Ctx,
  tag: string,
  paint: Paint,
  emit: (thickness: number, filled: boolean) => void,
): void {
  const st = strokeOf(tag, paint);
  const fill = filledOf(tag, paint);
  if (fill) emit(1, true);
  if (st.visible) emit(thicknessPx(ctx, st.width), false);
}

function handleTag(ctx: Ctx, rawTag: string, paint: Paint): boolean {
  const name = (/^<\s*([a-zA-Z][\w:-]*)/.exec(rawTag)?.[1] ?? '').toLowerCase();
  if (name === 'g' || name === 'svg') {
    return attr(rawTag, 'transform') === undefined;
  }
  if (attr(rawTag, 'transform') !== undefined) return false;
  // Inline style (fill:none etc.) is outside the parsed subset: fall back.
  if (attr(rawTag, 'style') !== undefined) return false;
  if (hidden(rawTag)) return true;

  if (name === 'rect') {
    const w = num(rawTag, 'width');
    const h = num(rawTag, 'height');
    if (w <= 0 || h <= 0) return true;
    const x = num(rawTag, 'x');
    const y = num(rawTag, 'y');
    const rx = num(rawTag, 'rx', num(rawTag, 'ry', 0));
    const minSide = Math.min(w, h);
    const rounding = rx > 0 ? Math.max(1, Math.min(8, Math.round((rx / minSide) * 16))) : 0;
    emitOutlineAndFill(ctx, rawTag, paint, (thickness, filled) => addBox(ctx, x, y, w, h, thickness, filled, filled ? 0 : rounding));
    return true;
  }
  if (name === 'line') {
    const st = strokeOf(rawTag, paint);
    if (!st.visible) return true;
    addSegment(ctx, num(rawTag, 'x1'), num(rawTag, 'y1'), num(rawTag, 'x2'), num(rawTag, 'y2'), thicknessPx(ctx, st.width));
    return true;
  }
  if (name === 'circle') {
    const r = num(rawTag, 'r');
    if (r <= 0) return true;
    const cx = num(rawTag, 'cx');
    const cy = num(rawTag, 'cy');
    emitOutlineAndFill(ctx, rawTag, paint, (thickness, filled) => addEllipse(ctx, cx, cy, r, r, thickness, filled));
    return true;
  }
  if (name === 'ellipse') {
    const rx = num(rawTag, 'rx');
    const ry = num(rawTag, 'ry');
    if (rx <= 0 || ry <= 0) return true;
    const cx = num(rawTag, 'cx');
    const cy = num(rawTag, 'cy');
    emitOutlineAndFill(ctx, rawTag, paint, (thickness, filled) => addEllipse(ctx, cx, cy, rx, ry, thickness, filled));
    return true;
  }
  if (name === 'polyline' || name === 'polygon') {
    const pts = (attr(rawTag, 'points') ?? '').trim().split(/[\s,]+/).map(Number);
    if (pts.length < 4 || pts.length % 2 !== 0 || pts.some((n) => !Number.isFinite(n))) return true;
    const vertices: { x: number; y: number }[] = [];
    for (let k = 0; k < pts.length; k += 2) vertices.push({ x: pts[k] ?? 0, y: pts[k + 1] ?? 0 });
    const closed = name === 'polygon';
    const st = strokeOf(rawTag, paint);
    const fill = filledOf(rawTag, paint);
    if (fill) {
      // Filled polygon: emit as a native box only when axis-aligned rectangle;
      // otherwise fall back to raster so arbitrary polygons are not lost.
      const xs = vertices.map((v) => v.x);
      const ys = vertices.map((v) => v.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const isRect = closed && vertices.every((v) => (v.x === minX || v.x === maxX) && (v.y === minY || v.y === maxY));
      if (!isRect) return false;
      addBox(ctx, minX, minY, maxX - minX, maxY - minY, 1, true);
    }
    if (st.visible) {
      const t = thicknessPx(ctx, st.width);
      for (let k = 0; k + 1 < vertices.length; k++) {
        const a = vertices[k];
        const b = vertices[k + 1];
        if (!a || !b) continue;
        addSegment(ctx, a.x, a.y, b.x, b.y, t);
      }
      if (closed && vertices.length > 1) {
        const a = vertices[vertices.length - 1];
        const b = vertices[0];
        if (a && b) addSegment(ctx, a.x, a.y, b.x, b.y, t);
      }
    }
    return true;
  }
  if (name === 'path') {
    const d = decoded(attr(rawTag, 'd'));
    const subs = parseLinearPath(d);
    if (subs === null) return false;
    const st = strokeOf(rawTag, paint);
    const fill = filledOf(rawTag, paint);
    if (fill) {
      // Only axis-aligned closed rectangles can become a native box.
      for (const sub of subs) {
        if (!sub.closed || sub.points.length < 4) return false;
        const xs = sub.points.map((p) => p.x);
        const ys = sub.points.map((p) => p.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const isRect = sub.points.every((p) => (p.x === minX || p.x === maxX) && (p.y === minY || p.y === maxY));
        if (!isRect) return false;
        addBox(ctx, minX, minY, maxX - minX, maxY - minY, 1, true);
      }
    }
    if (st.visible) {
      const t = thicknessPx(ctx, st.width);
      for (const sub of subs) {
        for (let k = 0; k + 1 < sub.points.length; k++) {
          const a = sub.points[k];
          const b = sub.points[k + 1];
          if (!a || !b) continue;
          addSegment(ctx, a.x, a.y, b.x, b.y, t);
        }
        if (sub.closed && sub.points.length > 1) {
          const a = sub.points[sub.points.length - 1];
          const b = sub.points[0];
          if (a && b) addSegment(ctx, a.x, a.y, b.x, b.y, t);
        }
      }
    }
    return true;
  }
  return false;
}

/** Returns native objects for a strictly supported SVG, or null when any part
 *  needs the raster fallback. Coordinates fit inside a `maxDots` square while
 *  preserving the viewBox aspect ratio. */
export function svgToNativeObjects(svg: string, maxDots: number): SvgNativeResult | null {
  const source = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<(defs|clipPath|mask|style|title|desc|metadata)\b[\s\S]*?<\/\1>/gi, '');
  const vb = parseViewBox(source);
  const maxDim = Math.max(vb.width, vb.height);
  if (!(maxDim > 0) || !(maxDots > 0)) return null;
  const scale = maxDots / maxDim;
  const rootTag = /<svg\b[^>]*>/i.exec(source)?.[0] ?? '';
  const rootStroke = attr(rootTag, 'stroke');
  const rootFill = attr(rootTag, 'fill');
  const ctx: Ctx = { scale, minX: vb.minX, minY: vb.minY, out: [], tooMany: false };
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)\b[^>]*>/g;
  const rootStrokeWidthRaw = attr(rootTag, 'stroke-width');
  const rootStrokeWidth = rootStrokeWidthRaw !== undefined ? Number.parseFloat(rootStrokeWidthRaw) : 1;
  // Inherited paint stack: <g fill="none" stroke="#000"> applies to children.
  const stack: Paint[] = [
    { stroke: rootStroke, fill: rootFill, strokeWidth: Number.isFinite(rootStrokeWidth) ? rootStrokeWidth : 1 },
  ];
  let m: RegExpExecArray | null;
  let count = 0;
  while ((m = tagRe.exec(source))) {
    count++;
    if (count > 4000) return null;
    const closing = (m[1] ?? '') === '/';
    const rawTag = m[0];
    const name = (m[2] ?? '').toLowerCase();
    if (name === 'svg') continue;
    if (name === 'g') {
      if (closing) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      if (attr(rawTag, 'transform') !== undefined) return null;
      const parent = stack[stack.length - 1];
      if (!parent) return null;
      const swRaw = attr(rawTag, 'stroke-width');
      const sw = swRaw !== undefined ? Number.parseFloat(swRaw) : parent.strokeWidth;
      stack.push({
        stroke: attr(rawTag, 'stroke') ?? parent.stroke,
        fill: attr(rawTag, 'fill') ?? parent.fill,
        strokeWidth: Number.isFinite(sw) ? sw : parent.strokeWidth,
      });
      continue;
    }
    if (closing) continue;
    const cur = stack[stack.length - 1];
    if (!cur) return null;
    if (!handleTag(ctx, rawTag, cur)) return null;
    if (ctx.tooMany) return null;
  }
  if (ctx.out.length === 0) return null;
  return {
    width: Math.max(1, Math.round(vb.width * scale)),
    height: Math.max(1, Math.round(vb.height * scale)),
    objects: ctx.out,
  };
}