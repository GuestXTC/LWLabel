import { designAsPageLabel, type LabelConfig } from "../../types/LabelConfig";
import { grouped, ungrouped, isGroup, walkObjects, type GroupObject, type LabelObject } from "../../types/Group";
import { sheetLayoutDots } from "../labelsAcross";
import { objectBoundsDots } from "../objectBounds";

export interface PtMm { x: number; y: number }

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Non-rectangular die-cut outline polygon in mm (origin top-left of label). */
export function outlinePolygonMm(label: Pick<LabelConfig, "widthMm" | "heightMm" | "outline">): PtMm[] {
  const w = label.widthMm;
  const h = label.heightMm;
  const o = label.outline;
  const shape = o?.shape ?? "rect";
  if (shape === "polygon" && o?.pointsMm && o.pointsMm.length >= 3) {
    return o.pointsMm.map((p) => ({ x: p.x, y: p.y }));
  }
  let pts: PtMm[] = [];
  if (shape === "circle" || shape === "oval") {
    const cx = w / 2;
    const cy = h / 2;
    const rx = (shape === "circle" ? Math.min(w, h) : w) / 2;
    const ry = (shape === "circle" ? Math.min(w, h) : h) / 2;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: round3(cx + rx * Math.cos(a)), y: round3(cy + ry * Math.sin(a)) });
    }
  } else if (shape === "triangle") {
    pts = [{ x: round3(w / 2), y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  } else if (shape === "rounded" && (o?.cornerRadiusMm ?? 0) > 0) {
    const r = Math.min(o?.cornerRadiusMm ?? 0, w / 2, h / 2);
    const corners: [number, number, number][] = [
      [w - r, r, -Math.PI / 2],
      [w - r, h - r, 0],
      [r, h - r, Math.PI / 2],
      [r, r, Math.PI],
    ];
    for (const [cx, cy, a0] of corners) {
      for (let k = 0; k <= 8; k++) {
        const a = a0 + (k / 8) * (Math.PI / 2);
        pts.push({ x: round3(cx + r * Math.cos(a)), y: round3(cy + r * Math.sin(a)) });
      }
    }
  } else {
    pts = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  }
  const rot = o?.rotationDeg ?? 0;
  if (rot === 0) return pts;
  const rad = (rot * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return pts.map((p) => {
    const dx = p.x - w / 2;
    const dy = p.y - h / 2;
    return { x: round3(w / 2 + dx * c - dy * s), y: round3(h / 2 + dx * s + dy * c) };
  });
}

export function pointInPolygonMm(pt: PtMm, poly: readonly PtMm[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const intersect = (a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / ((b.y - a.y) || 1e-9) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segCross(p1: PtMm, p2: PtMm, p3: PtMm, p4: PtMm): boolean {
  const cross = (a: PtMm, b: PtMm, c: PtMm) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const d1 = cross(p1, p2, p3);
  const d2 = cross(p1, p2, p4);
  const d3 = cross(p3, p4, p1);
  const d4 = cross(p3, p4, p2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function rectInsideOutlineMm(x: number, y: number, w: number, h: number, poly: readonly PtMm[]): boolean {
  const edge: PtMm[] = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }];
  const corners = edge.slice(0, 4);
  if (!corners.every((c) => pointInPolygonMm(c, poly))) return false;
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i];
    const b = edge[i + 1];
    if (!a || !b) continue;
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j];
      const q = poly[(j + 1) % poly.length];
      if (p && q && segCross(a, b, p, q)) return false;
    }
  }
  return true;
}

/** Leaf ids whose bounding boxes cross outside the non-rect die-cut outline. */
export function objectsOutsideOutlineMm(
  objects: readonly LabelObject[],
  label: LabelConfig,
): string[] {
  if (!label.outline || label.outline.shape === "rect") return [];
  const poly = outlinePolygonMm(label);
  const dpmm = label.dpmm || 8;
  const out: string[] = [];
  for (const o of walkObjects(objects)) {
    if (isGroup(o)) continue;
    // Text, tables and groups do not share a props.width/height contract.
    // Reuse the selection/printing bounds so non-rectangular checks see their
    // real footprint instead of a zero-sized anchor point.
    const b = objectBoundsDots(o, { label: designAsPageLabel(label) });
    if (!rectInsideOutlineMm(b.x / dpmm, b.y / dpmm, b.width / dpmm, b.height / dpmm, poly)) out.push(o.id);
  }
  return Array.from(new Set(out));
}

export function outlineSvgPathMm(label: Pick<LabelConfig, "widthMm" | "heightMm" | "outline">): string {
  const poly = outlinePolygonMm(label);
  const first = poly[0];
  if (!first) return "";
  const rest = poly.slice(1).map((p) => `L${p.x} ${p.y}`).join(" ");
  return `M${first.x} ${first.y} ${rest} Z`;
}

export function labelOutlineCssClipPath(label: Pick<LabelConfig, "widthMm" | "heightMm" | "outline">, pxPerMm = 4): string | undefined {
  const o = label.outline;
  if (!o || o.shape === "rect" || o.shape === "rounded") return undefined;
  if (o.shape === "circle") {
    const r = Math.min(label.widthMm, label.heightMm) / 2 * pxPerMm;
    return `circle(${r}px at 50% 50%)`;
  }
  if (o.shape === "oval") return "ellipse(50% 50% at 50% 50%)";
  if (o.shape === "triangle") return "polygon(50% 0%, 100% 100%, 0% 100%)";
  if (o.shape === "polygon" && o.pointsMm && o.pointsMm.length >= 3) {
    const pts = o.pointsMm.map((p) => `${Math.round((p.x / label.widthMm) * 1000) / 10}%, ${Math.round((p.y / label.heightMm) * 1000) / 10}%`);
    return `polygon(${pts.join(", ")})`;
  }
  return undefined;
}

/** Label orientation independent from page orientation. */
export function orientedDimensionsMm(label: Pick<LabelConfig, "widthMm" | "heightMm" | "labelOrientationDeg" | "pageOrientationDeg">): { widthMm: number; heightMm: number; labelDeg: number; pageDeg: number } {
  const labelDeg = label.labelOrientationDeg ?? 0;
  const pageDeg = label.pageOrientationDeg ?? 0;
  const swapL = labelDeg === 90 || labelDeg === 270;
  const swapP = pageDeg === 90 || pageDeg === 270;
  const w = swapL ? label.heightMm : label.widthMm;
  const h = swapL ? label.widthMm : label.heightMm;
  return { widthMm: swapP ? h : w, heightMm: swapP ? w : h, labelDeg, pageDeg };
}

/** Rotate objects (and group children recursively) around a label box center (dots). */
export function rotateObjectsInBox(objects: readonly LabelObject[], widthMm: number, heightMm: number, dpmm: number, deg: number): LabelObject[] {
  const cx0 = (widthMm * dpmm) / 2;
  const cy0 = (heightMm * dpmm) / 2;
  const norm = ((Math.round(deg) % 360) + 360) % 360;
  if (norm === 0) return [...objects];
  const rot = (node: LabelObject): LabelObject => {
    const dx = node.x - cx0;
    const dy = node.y - cy0;
    let nx = node.x;
    let ny = node.y;
    if (norm === 90) { nx = cx0 - dy; ny = cy0 + dx; }
    else if (norm === 180) { nx = cx0 - dx; ny = cy0 - dy; }
    else if (norm === 270) { nx = cx0 + dy; ny = cy0 - dx; }
    const base = { ...node, x: Math.round(nx), y: Math.round(ny), rotation: ((node.rotation + norm) % 360) };
    return isGroup(base) ? { ...base, children: base.children.map(rot) } : base;
  };
  return objects.map(rot);
}

export type PageRole = "template" | "background" | "front" | "back";
export interface TemplatePageMeta { pageIndex: number; name: string; role: PageRole; enabled?: boolean }

export function getTemplatePagesMeta(pages: readonly { objects: LabelObject[] }[], label: Pick<LabelConfig, "templatePagesMeta" | "duplex">): TemplatePageMeta[] {
  const meta = label.templatePagesMeta ?? [];
  return pages.map((_, i) => {
    const found = meta.find((m) => m.pageIndex === i);
    const defaultRole: PageRole = label.duplex?.enabled ? (i % 2 === 0 ? "front" : "back") : "template";
    return {
      pageIndex: i,
      name: found?.name ?? `模板页 ${i + 1}`,
      role: found?.role ?? defaultRole,
      enabled: found?.enabled ?? true,
    };
  });
}

export function upsertTemplatePageMeta(list: readonly TemplatePageMeta[], entry: TemplatePageMeta): TemplatePageMeta[] {
  const exists = list.some((m) => m.pageIndex === entry.pageIndex);
  const next = exists ? list.map((m) => (m.pageIndex === entry.pageIndex ? { ...m, ...entry } : m)) : [...list, entry];
  return [...next].sort((a, b) => a.pageIndex - b.pageIndex);
}

export function partitionLayers<T extends LabelObject>(objects: readonly T[]): { background: T[]; foreground: T[] } {
  const background: T[] = [];
  const foreground: T[] = [];
  for (const o of objects) {
    if (o.layerRole === "background") background.push(o);
    else foreground.push(o);
  }
  return { background, foreground };
}

export function orderBackgroundFirst<T extends LabelObject>(objects: readonly T[]): T[] {
  const { background, foreground } = partitionLayers(objects);
  return [...background, ...foreground];
}

export function groupNodesByIds(objects: readonly LabelObject[], id: string, selectedIds: readonly string[]): LabelObject[] {
  const target = new Set(selectedIds);
  const picked = objects.filter((o) => target.has(o.id) && !o.locked);
  const rest = objects.filter((o) => !target.has(o.id) || o.locked);
  if (picked.length < 2) return [...objects];
  const g: GroupObject = grouped(id, picked);
  return [...rest, g];
}

export function ungroupNodeById(objects: readonly LabelObject[], groupId: string): LabelObject[] {
  const out: LabelObject[] = [];
  for (const o of objects) {
    if (o.id === groupId && isGroup(o)) {
      out.push(...ungrouped(o));
    } else if (isGroup(o)) {
      out.push({ ...o, children: ungroupNodeById(o.children, groupId) });
    } else {
      out.push(o);
    }
  }
  return out;
}

export function canDragOrResizeObject(obj: { locked?: boolean; positionLocked?: boolean }): boolean {
  return !obj.locked && !obj.positionLocked;
}

export function canEditContentObject(obj: { locked?: boolean }): boolean {
  return !obj.locked;
}

export function togglePositionLock(objects: readonly LabelObject[], ids: readonly string[]): LabelObject[] {
  const set = new Set(ids);
  return objects.map(function visit(o: LabelObject): LabelObject {
    const base = set.has(o.id) ? { ...o, positionLocked: !o.positionLocked } : { ...o };
    return isGroup(base) ? { ...base, children: base.children.map(visit) } : base;
  });
}

/** Dual snap: smart object-edge alignment inside tolerance wins over custom mm grid. */
export function dualSnapMm(
  valueMm: number,
  gridMm: number,
  gridEnabled: boolean,
  targetEdgesMm: readonly number[],
  smartEnabled: boolean,
  toleranceMm = 1.0,
): { valueMm: number; source: "smart" | "grid" | "none" } {
  if (smartEnabled && targetEdgesMm.length > 0) {
    let best: { d: number; v: number } | null = null;
    for (const t of targetEdgesMm) {
      const d = Math.abs(t - valueMm);
      if (d <= toleranceMm && (!best || d < best.d)) best = { d, v: t };
    }
    if (best) return { valueMm: Math.round(best.v * 1000) / 1000, source: "smart" };
  }
  if (gridEnabled && gridMm > 0) {
    return { valueMm: Math.round(Math.round(valueMm / gridMm) * gridMm * 1000) / 1000, source: "grid" };
  }
  return { valueMm, source: "none" };
}

export function mirrorObjectsAcrossAxisMm(
  objects: readonly LabelObject[],
  selectedIds: readonly string[],
  axis: "vertical" | "horizontal",
  axisMm: number,
  dpmm: number,
  label?: LabelConfig,
): LabelObject[] {
  const set = new Set(selectedIds);
  const axisDots = axisMm * dpmm;
  const pageLabel = designAsPageLabel(label ?? { widthMm: axisMm * 2, heightMm: axisMm * 2, dpmm });
  function mirroredPosition(o: LabelObject): LabelObject {
    const b = objectBoundsDots(o, { label: pageLabel });
    if (axis === "vertical") {
      const mirroredLeft = 2 * axisDots - (b.x + b.width);
      return { ...o, x: Math.round(o.x + mirroredLeft - b.x) } as LabelObject;
    }
    const mirroredTop = 2 * axisDots - (b.y + b.height);
    return { ...o, y: Math.round(o.y + mirroredTop - b.y) } as LabelObject;
  }
  function visit(o: LabelObject, ancestorSelected = false): LabelObject {
    const selected = ancestorSelected || set.has(o.id);
    if (isGroup(o)) {
      const children = o.children.map((child) => visit(child, selected));
      if (!selected) return { ...o, children } as LabelObject;
      // Children carry their own flips; toggling the group as well would flip
      // them twice. The group's origin still follows its mirrored bounding box.
      return { ...mirroredPosition(o), children } as LabelObject;
    }
    if (!selected) return o;
    const moved = mirroredPosition(o);
    if (axis === "vertical") return { ...moved, flipH: !o.flipH } as LabelObject;
    return { ...moved, flipV: !o.flipV } as LabelObject;
  }
  return objects.map((o) => visit(o));
}

export interface DuplexSheetPlan {
  sheetIndex: number;
  side: "front" | "back";
  pageIndex: number;
  rotationDeg: number;
}

export function planDuplexSequence(pages: readonly { objects: LabelObject[] }[], label: Pick<LabelConfig, "duplex">): DuplexSheetPlan[] {
  if (!label.duplex?.enabled) return pages.map((_, i) => ({ sheetIndex: i, side: "front", pageIndex: i, rotationDeg: 0 }));
  const out: DuplexSheetPlan[] = [];
  let sheet = 0;
  const backRot = label.duplex.backRotationDeg ?? (label.duplex.flipOn === "short-edge" ? 180 : 0);
  const used = new Set<number>();
  for (let i = 0; i < pages.length; i++) {
    if (used.has(i)) continue;
    const back = label.duplex.backPageIndex !== undefined ? label.duplex.backPageIndex : (i % 2 === 0 ? i + 1 : i - 1);
    out.push({ sheetIndex: sheet, side: "front", pageIndex: i, rotationDeg: 0 });
    if (back >= 0 && back < pages.length && back !== i && !used.has(back)) {
      out.push({ sheetIndex: sheet, side: "back", pageIndex: back, rotationDeg: backRot });
      used.add(back);
    }
    used.add(i);
    sheet++;
  }
  return out;
}

export interface HeteroNUpCell {
  cellIndex: number;
  pageIndex: number;
  xDots: number;
  yDots: number;
  widthDots: number;
  heightDots: number;
}

export function planHeteroNUpCells(label: LabelConfig, pageCount: number): HeteroNUpCell[] {
  const layout = sheetLayoutDots(label);
  if (!layout || pageCount < 1) return [];
  const cellPages = label.labelsAcross?.cellPages;
  return layout.cellsDots.map((c, i) => {
    const mapped = cellPages && cellPages.length > 0 ? cellPages[i % cellPages.length] ?? 0 : i % pageCount;
    const pageIndex = Math.max(0, Math.min(pageCount - 1, mapped));
    return { cellIndex: i, pageIndex, xDots: c.x, yDots: c.y, widthDots: c.width, heightDots: c.height };
  });
}

/** Merge single-label ZPL blocks into one mixed-template N-up ^XA..^XZ job by shifting ^FO/^FT. */
export function composeHeteroNUpZpl(cells: readonly { zpl: string; xDots: number; yDots: number }[]): string {
  const bodyParts: string[] = [];
  for (const cell of cells) {
    const lines = cell.zpl.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith("^XA") || line === "^XZ") continue;
      if (line.startsWith("^PW") || line.startsWith("^LL") || line.startsWith("^MM") || line.startsWith("^MT") || line.startsWith("^MN") || line.startsWith("^CI") || line.startsWith("^MF") || line.startsWith("^ML")) continue;
      const m = line.match(/^\^(FO|FT)(\d+),(\d+)(.*)$/);
      if (m) {
        const cmd = m[1] ?? "FO";
        const x = Number(m[2]) + cell.xDots;
        const y = Number(m[3]) + cell.yDots;
        bodyParts.push(`^${cmd}${x},${y}${m[4] ?? ""}`);
      } else {
        bodyParts.push(line);
      }
    }
  }
  return ["^XA", ...bodyParts, "^XZ"].join("\n");
}
