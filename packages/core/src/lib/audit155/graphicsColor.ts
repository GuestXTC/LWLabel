/** 图形、图片与颜色处理（19 项：#189/#190/#192/#194-#198/#201/#203/#204/#206-#211/#213/#214）。 */

export interface Pt { x: number; y: number }

/** #189 自由手绘多段线与节点拖拽编辑 */
export interface PolylineState { points: Pt[]; closed: boolean; selectedNode: number | null }

export function createPolyline(points: readonly Pt[] = [], closed = false): PolylineState {
  return { points: points.map((p) => ({ ...p })), closed, selectedNode: null };
}

export type PolylineAction =
  | { type: "addPoint"; x: number; y: number }
  | { type: "moveNode"; index: number; x: number; y: number }
  | { type: "insertAfter"; index: number; x: number; y: number }
  | { type: "deleteNode"; index: number }
  | { type: "selectNode"; index: number | null }
  | { type: "setClosed"; closed: boolean };

export function reducePolyline(state: PolylineState, action: PolylineAction): PolylineState {
  switch (action.type) {
    case "addPoint": return { ...state, points: [...state.points, { x: action.x, y: action.y }], selectedNode: state.points.length };
    case "moveNode": {
      if (action.index < 0 || action.index >= state.points.length) return state;
      return { ...state, points: state.points.map((p, i) => i === action.index ? { x: action.x, y: action.y } : p) };
    }
    case "insertAfter": {
      const pts = state.points.slice();
      pts.splice(Math.max(0, Math.min(pts.length, action.index + 1)), 0, { x: action.x, y: action.y });
      return { ...state, points: pts, selectedNode: action.index + 1 };
    }
    case "deleteNode": {
      const minLen = state.closed ? 3 : 2;
      if (state.points.length <= minLen || action.index < 0 || action.index >= state.points.length) return state;
      return { ...state, points: state.points.filter((_, i) => i !== action.index), selectedNode: null };
    }
    case "selectNode": return { ...state, selectedNode: action.index !== null && action.index >= 0 && action.index < state.points.length ? action.index : null };
    case "setClosed": return { ...state, closed: action.closed };
  }
}

function catmullRomToBezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt): { c1: Pt; c2: Pt } {
  return { c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 } };
}

export function polylineToPathD(state: PolylineState, smooth = false): string {
  const pts = state.points;
  if (pts.length === 0) return "";
  const f = (n: number) => Math.round(n * 100) / 100;
  if (!smooth || pts.length < 3) {
    return `M ${f(pts[0]?.x ?? 0)} ${f(pts[0]?.y ?? 0)}` + pts.slice(1).map((p) => ` L ${f(p.x)} ${f(p.y)}`).join("") + (state.closed ? " Z" : "");
  }
  const first = pts[0] ?? { x: 0, y: 0 };
  let d = `M ${f(first.x)} ${f(first.y)}`;
  const n = pts.length;
  for (let i = 0; i < (state.closed ? n : n - 1); i++) {
    const p0 = pts[(i - 1 + n) % n] ?? first;
    const p1 = pts[i % n] ?? first;
    const p2 = pts[(i + 1) % n] ?? first;
    const p3 = pts[(i + 2) % n] ?? first;
    if (!state.closed && i === 0) {
      const a = p1, b = p2, c = p3;
      const d1 = { c1: { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 }, c2: { x: b.x - (c.x - a.x) / 6, y: b.y - (c.y - a.y) / 6 } };
      d += ` C ${f(d1.c1.x)} ${f(d1.c1.y)} ${f(d1.c2.x)} ${f(d1.c2.y)} ${f(b.x)} ${f(b.y)}`;
      continue;
    }
    const { c1, c2 } = catmullRomToBezier(p0, p1, p2, p3);
    d += ` C ${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d + (state.closed ? " Z" : "");
}

export function polylineLengthMm(points: readonly Pt[], closed: boolean): number {
  let len = 0;
  const count = closed ? points.length : Math.max(0, points.length - 1);
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (a && b) len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

/** #190 点线/点划线样式与虚线节距/pt */
export type DashPresetId = "solid" | "dash" | "dot" | "dashDot" | "dashDotDot" | "custom";
const PT_TO_MM = 25.4 / 72;
export function dashPatternInMm(preset: DashPresetId, lineWidthPt: number, customPt?: readonly number[]): number[] {
  const w = Math.max(0.1, lineWidthPt);
  switch (preset) {
    case "solid": return [];
    case "dash": return [4 * w * PT_TO_MM, 2 * w * PT_TO_MM].map((v) => Math.round(v * 100) / 100);
    case "dot": return [w * PT_TO_MM, 1.5 * w * PT_TO_MM].map((v) => Math.round(v * 100) / 100);
    case "dashDot": return [4 * w * PT_TO_MM, 1.5 * w * PT_TO_MM, w * PT_TO_MM, 1.5 * w * PT_TO_MM].map((v) => Math.round(v * 100) / 100);
    case "dashDotDot": return [4 * w, 1.5 * w, w, 1.5 * w, w, 1.5 * w].map((v) => Math.round(v * PT_TO_MM * 100) / 100);
    case "custom": return (customPt ?? []).map((v) => Math.round(Math.max(0, v) * PT_TO_MM * 100) / 100);
  }
}

/** #192 透明填充与实心白底遮挡控制 */
export interface FillRenderSpec { fillMode: "none" | "solid" | "semiTransparent"; colorHex: string; opacityPct: number }
export function resolveFillRender(spec: FillRenderSpec): { fillCss: string; fillOpacity: number; isKnockoutWhite: boolean; zplNote: string } {
  if (spec.fillMode === "none") return { fillCss: "none", fillOpacity: 0, isKnockoutWhite: false, zplNote: "透明无填充，下层内容可透出" };
  const hex = spec.colorHex.toUpperCase();
  if (hex === "#FFFFFF" || hex === "WHITE") {
    return { fillCss: "#FFFFFF", fillOpacity: 1, isKnockoutWhite: true, zplNote: "实心白底遮挡：在热敏/喷墨叠放时用白底矩形先擦除下层再绘制上层文字" };
  }
  const op = spec.fillMode === "semiTransparent" ? Math.max(0, Math.min(100, spec.opacityPct)) / 100 : 1;
  return { fillCss: hex, fillOpacity: op, isKnockoutWhite: false, zplNote: op < 1 ? "半透明填充（屏幕与彩色喷墨预览生效；单色热敏按抖动灰度处理）" : "实心填充" };
}

/** #194 多页 TIFF / WMF / EMF / SVG 图形导入：真实二进制头识别与 TIFF IFD 页数统计。 */
export function sniffGraphicFormat(bytes: Uint8Array): "png" | "jpeg" | "tiff" | "gif" | "bmp" | "svg" | "emf" | "wmf" | "unknown" {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 4 && ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00))) return "tiff";
  if (bytes.length >= 6) {
    const sig = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0);
    if (sig === "GIF8") return "gif";
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return "bmp";
  if (bytes.length >= 44 && bytes[40] === 0x45 && bytes[41] === 0x4d && bytes[42] === 0x46) return "emf";
  if (bytes.length >= 4 && ((bytes[0] === 0xd7 && bytes[1] === 0xcd && bytes[2] === 0xc6 && bytes[3] === 0x9a) || (bytes[0] === 0x01 && bytes[1] === 0x00 && bytes[2] === 0x00 && bytes[3] === 0x00))) return "wmf";
  const headText = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 512)).toLowerCase();
  if (headText.includes("<svg")) return "svg";
  return "unknown";
}

export function countTiffPages(bytes: Uint8Array): { format: string; pageCount: number; error?: string } {
  if (sniffGraphicFormat(bytes) !== "tiff") return { format: "非 TIFF 格式", pageCount: 1 };
  const little = (bytes[0] ?? 0) === 0x49;
  const u16 = (o: number) => little ? ((bytes[o] ?? 0) | ((bytes[o + 1] ?? 0) << 8)) : (((bytes[o] ?? 0) << 8) | (bytes[o + 1] ?? 0));
  const u32 = (o: number) => little
    ? ((bytes[o] ?? 0) | ((bytes[o + 1] ?? 0) << 8) | ((bytes[o + 2] ?? 0) << 16) | ((bytes[o + 3] ?? 0) << 24)) >>> 0
    : (((bytes[o] ?? 0) << 24) | ((bytes[o + 1] ?? 0) << 16) | ((bytes[o + 2] ?? 0) << 8) | (bytes[o + 3] ?? 0)) >>> 0;
  let ifdOffset = u32(4);
  let pages = 0;
  const seen = new Set<number>();
  while (ifdOffset > 0 && ifdOffset + 2 <= bytes.length && pages < 10000) {
    if (seen.has(ifdOffset)) return { format: "TIFF (多页)", pageCount: pages, error: "IFD 链表出现循环引用" };
    seen.add(ifdOffset);
    pages++;
    const entryCount = u16(ifdOffset);
    const nextOffPos = ifdOffset + 2 + entryCount * 12;
    if (nextOffPos + 4 > bytes.length) break;
    ifdOffset = u32(nextOffPos);
  }
  return { format: "TIFF (多页)", pageCount: Math.max(1, pages) };
}

export function parseEmfPhysicalSizeMm(bytes: Uint8Array): { widthMm: number; heightMm: number } | null {
  if (sniffGraphicFormat(bytes) !== "emf" || bytes.length < 40) return null;
  const i32 = (o: number) => ((bytes[o] ?? 0) | ((bytes[o + 1] ?? 0) << 8) | ((bytes[o + 2] ?? 0) << 16) | ((bytes[o + 3] ?? 0) << 24));
  const l = i32(24), t = i32(28), r = i32(32), b = i32(36); // rclFrame 单位为 0.01mm
  return { widthMm: Math.round(Math.abs(r - l) / 100 * 100) / 100, heightMm: Math.round(Math.abs(b - t) / 100 * 100) / 100 };
}

/** #195 SVG/EMF 矢量图转原生矢量指令：直线/矩形/圆/椭圆直接转 ^GB/^GE，多边形与任意路径光栅化为 ^GFA 位图。 */
export function parseSvgPrimitivesToVectorCommands(svg: string, dpmm: number): { nativeLines: string[]; polylines: { points: Pt[]; closed: boolean }[]; circleBounds: { x: number; y: number; w: number; h: number }[] } {
  const clean = svg.replace(/<!--[\s\S]*?-->/g, "");
  const toDots = (mm: number) => Math.round(mm * dpmm);
  const attr = (tagStr: string, name: string) => {
    const m = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`).exec(tagStr);
    return m ? Number(m[1]) : 0;
  };
  const nativeLines: string[] = [];
  const polylines: { points: Pt[]; closed: boolean }[] = [];
  const circleBounds: { x: number; y: number; w: number; h: number }[] = [];
  const tagRe = /<(rect|circle|ellipse|line|polyline|polygon)\b[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(clean)) !== null) {
    const tag = m[0] ?? "";
    const kind = m[1] ?? "";
    if (kind === "rect") {
      const w = toDots(attr(tag, "width")), h = toDots(attr(tag, "height"));
      const x = toDots(attr(tag, "x")), y = toDots(attr(tag, "y"));
      if (w > 0 && h > 0) nativeLines.push(`^FO${x},${y}^GB${w},${h},${Math.max(1, toDots(0.3))},B^FS`);
    } else if (kind === "circle") {
      const r = attr(tag, "r");
      const b = { x: attr(tag, "cx") - r, y: attr(tag, "cy") - r, w: r * 2, h: r * 2 };
      circleBounds.push(b);
      nativeLines.push(`^FO${toDots(b.x)},${toDots(b.y)}^GE${toDots(b.w)},${toDots(b.h)},${Math.max(1, toDots(0.3))},B^FS`);
    } else if (kind === "ellipse") {
      const b = { x: attr(tag, "cx") - attr(tag, "rx"), y: attr(tag, "cy") - attr(tag, "ry"), w: attr(tag, "rx") * 2, h: attr(tag, "ry") * 2 };
      circleBounds.push(b);
      nativeLines.push(`^FO${toDots(b.x)},${toDots(b.y)}^GE${toDots(b.w)},${toDots(b.h)},${Math.max(1, toDots(0.3))},B^FS`);
    } else if (kind === "line") {
      polylines.push({ points: [{ x: attr(tag, "x1"), y: attr(tag, "y1") }, { x: attr(tag, "x2"), y: attr(tag, "y2") }], closed: false });
    } else {
      const rawPts = (tag.match(/points\s*=\s*["']([^"']*)["']/)?.[1] ?? "").trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
      const pts: Pt[] = [];
      for (let i = 0; i + 1 < rawPts.length; i += 2) pts.push({ x: rawPts[i] ?? 0, y: rawPts[i + 1] ?? 0 });
      if (pts.length >= 2) polylines.push({ points: pts, closed: kind === "polygon" });
    }
  }
  return { nativeLines, polylines, circleBounds };
}

export function rasterizeToGfaPolylines(polylines: readonly { points: Pt[]; closed: boolean }[], boxWidthMm: number, boxHeightMm: number, dpmm: number): string {
  const W = Math.max(8, Math.round(boxWidthMm * dpmm)), H = Math.max(8, Math.round(boxHeightMm * dpmm));
  const bytesPerRow = Math.ceil(W / 8);
  const buf = new Uint8Array(bytesPerRow * H);
  const dot = (x: number, y: number) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
    const idx = yi * bytesPerRow + Math.floor(xi / 8);
    buf[idx] = (buf[idx] ?? 0) | (0x80 >> (xi % 8));
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    let x = Math.round(x0), y = Math.round(y0);
    const xe = Math.round(x1), ye = Math.round(y1);
    const dx = Math.abs(xe - x), sx = x < xe ? 1 : -1;
    const dy = -Math.abs(ye - y), sy = y < ye ? 1 : -1;
    let err = dx + dy;
    for (let step = 0; step < 100000; step++) {
      dot(x, y);
      if (x === xe && y === ye) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  };
  for (const pl of polylines) {
    const n = pl.points.length;
    for (let i = 0; i < (pl.closed ? n : n - 1); i++) {
      const a = pl.points[i], b = pl.points[(i + 1) % n];
      if (a && b) line(a.x * dpmm, a.y * dpmm, b.x * dpmm, b.y * dpmm);
    }
  }
  const total = buf.length;
  let hex = "";
  for (let i = 0; i < total; i++) hex += (buf[i] ?? 0).toString(16).padStart(2, "0").toUpperCase();
  return `^GFA,${total},${total},${bytesPerRow},${hex}`;
}

/** #196 图像缩放四模式 Stretch / Fit / Crop / 1:1 */
export type ImageFitMode = "stretch" | "fit" | "crop" | "actual1to1";
export function computeImagePlacement(imgWpx: number, imgHpx: number, boxWmm: number, boxHmm: number, imgDpi: number, mode: ImageFitMode): {
  renderWmm: number; renderHmm: number; offsetXmm: number; offsetYmm: number; scalePct: number; cropRectNorm?: { x: number; y: number; w: number; h: number };
} {
  const natWmm = imgWpx * 25.4 / Math.max(1, imgDpi);
  const natHmm = imgHpx * 25.4 / Math.max(1, imgDpi);
  if (mode === "stretch") return { renderWmm: boxWmm, renderHmm: boxHmm, offsetXmm: 0, offsetYmm: 0, scalePct: Math.round(boxWmm / Math.max(0.01, natWmm) * 100) };
  if (mode === "actual1to1") {
    // 1:1 保持图片按 DPI 换算的真实物理尺寸；超出放置框时由画布裁剪，不能静默缩放。
    return { renderWmm: natWmm, renderHmm: natHmm, offsetXmm: (boxWmm - natWmm) / 2, offsetYmm: (boxHmm - natHmm) / 2, scalePct: 100 };
  }
  const sFit = Math.min(boxWmm / Math.max(1e-6, natWmm), boxHmm / Math.max(1e-6, natHmm));
  if (mode === "fit") return { renderWmm: natWmm * sFit, renderHmm: natHmm * sFit, offsetXmm: (boxWmm - natWmm * sFit) / 2, offsetYmm: (boxHmm - natHmm * sFit) / 2, scalePct: Math.round(sFit * 100) };
  // crop: cover box, center crop normalized source
  const sCov = Math.max(boxWmm / Math.max(1e-6, natWmm), boxHmm / Math.max(1e-6, natHmm));
  const cropW = boxWmm / (natWmm * sCov), cropH = boxHmm / (natHmm * sCov);
  return { renderWmm: boxWmm, renderHmm: boxHmm, offsetXmm: 0, offsetYmm: 0, scalePct: Math.round(sCov * 100), cropRectNorm: { x: (1 - cropW) / 2, y: (1 - cropH) / 2, w: cropW, h: cropH } };
}

/** #197 图像物理尺寸与像素尺寸放置分离 */
export function physicalSizeFromPixels(pxW: number, pxH: number, dpi: number): { widthMm: number; heightMm: number } {
  return { widthMm: Math.round(pxW * 25.4 / Math.max(1, dpi) * 100) / 100, heightMm: Math.round(pxH * 25.4 / Math.max(1, dpi) * 100) / 100 };
}
export function pixelSizeForPhysicalMm(widthMm: number, heightMm: number, dpi: number): { widthPx: number; heightPx: number } {
  return { widthPx: Math.round(widthMm / 25.4 * dpi), heightPx: Math.round(heightMm / 25.4 * dpi) };
}

/** #198 画布直接裁剪图片（Crop）：归一化 0..1 坐标支持任意拖拽方向 */
export function normalizeCropRect(x0: number, y0: number, x1: number, y1: number): { x: number; y: number; w: number; h: number } {
  const c = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 1e6) / 1e6;
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  const ax = c(x0), ay = c(y0), bx = c(x1), by = c(y1);
  const x = Math.min(ax, bx), y = Math.min(ay, by);
  return { x, y, w: r6(Math.min(1 - x, Math.max(0, Math.abs(bx - ax)))), h: r6(Math.min(1 - y, Math.max(0, Math.abs(by - ay)))) };
}
export function applyCropFactor(current: { x: number; y: number; w: number; h: number }, crop: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.round((current.x + crop.x * current.w) * 100000) / 100000,
    y: Math.round((current.y + crop.y * current.h) * 100000) / 100000,
    w: Math.round(Math.max(0.01, crop.w * current.w) * 100000) / 100000,
    h: Math.round(Math.max(0.01, crop.h * current.h) * 100000) / 100000,
  };
}

/** #201 指定背景色透明（Color transparency）：对真实 RGBA 像素做容差透明化 */
export function makeColorTransparent(rgba: Uint8Array, targetHex: string, tolerance: number): { out: Uint8Array; transparentCount: number } {
  const out = new Uint8Array(rgba.length);
  out.set(rgba);
  const clean = targetHex.replace("#", "");
  const tr = parseInt(clean.slice(0, 2) || "ff", 16), tg = parseInt(clean.slice(2, 4) || "ff", 16), tb = parseInt(clean.slice(4, 6) || "ff", 16);
  let transparentCount = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const dr = (rgba[i] ?? 0) - tr, dg = (rgba[i + 1] ?? 0) - tg, db = (rgba[i + 2] ?? 0) - tb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist <= tolerance) { out[i + 3] = 0; transparentCount++; }
  }
  return { out, transparentCount };
}

/** #203 图片嵌入与外部链接双模式 */
export interface ImageAssetRef {
  id: string;
  fileName: string;
  mode: "embedded" | "linked";
  dataUrl?: string;
  externalPath?: string;
  fileSizeBytes: number;
}
export function switchImageMode(ref: ImageAssetRef, mode: "embedded" | "linked"): ImageAssetRef {
  return { ...ref, mode };
}
export function effectiveImageSource(ref: ImageAssetRef): string {
  return ref.mode === "embedded" ? (ref.dataUrl ?? "") : (ref.externalPath ?? ref.dataUrl ?? "");
}
export function describeImageRef(ref: ImageAssetRef): string {
  return ref.mode === "embedded"
    ? `内嵌模式：图片数据随 .lw 一起保存（${(ref.fileSizeBytes / 1024).toFixed(1)} KB），换电脑不失效`
    : `外链模式：仅保存路径 ${ref.externalPath ?? ""}（文档更小，移动原图文件会导致找不到图片）`;
}

function normalizeImagePath(input: string): { path: string; escaped: boolean } {
  const p = input.replace(/\\/g, "/");
  let prefix = "";
  let rest = p;
  if (p.startsWith("//")) { prefix = "//"; rest = p.slice(2); }
  else if (/^[A-Za-z]:\//.test(p)) { prefix = `${p.slice(0, 2)}/`; rest = p.slice(3); }
  else if (p.startsWith("/")) { prefix = "/"; rest = p.slice(1); }
  const stack: string[] = [];
  let escaped = false;
  for (const seg of rest.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (stack.length === 0) { escaped = true; break; }
      stack.pop();
    } else stack.push(seg);
  }
  return { path: prefix + stack.join("/"), escaped };
}

/** #204 数据库字段绑定动态图片（路径 / URL）：拒绝目录穿越、脚本/本地 file 协议、协议相对 // 地址、默认 SVG 与默认明文 HTTP 外链。 */
export function resolveDynamicImage(fieldValue: string, opts: { baseDir?: string; urlPrefix?: string; allowRemoteHttp?: boolean; allowedExtensions?: string[] } = {}): { url: string; ok: boolean; reason?: string } {
  const raw = fieldValue.trim();
  if (!raw) return { url: "", ok: false, reason: "字段值为空，使用默认占位图" };
  const exts = (opts.allowedExtensions ?? ["png", "jpg", "jpeg", "gif", "bmp", "webp"]).map((e) => e.toLowerCase());
  const checkRemoteUrl = (candidate: string, expectedBasePath?: string): { url: string; ok: boolean; reason?: string } => {
    if (opts.allowRemoteHttp === false) return { url: "", ok: false, reason: "策略禁止远程图片外链" };
    if (/^http:\/\//i.test(candidate) && opts.allowRemoteHttp !== true) {
      return { url: "", ok: false, reason: "安全拦截：默认禁止明文 HTTP 远程图片，请改用 HTTPS 或显式开启 allowRemoteHttp" };
    }
    let parsed: URL;
    try { parsed = new URL(candidate); } catch { return { url: "", ok: false, reason: "远程图片 URL 格式无效" }; }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { url: "", ok: false, reason: "安全拦截：仅允许 http/https 远程图片 URL" };
    }
    if (!parsed.hostname) return { url: "", ok: false, reason: "远程图片 URL 缺少主机名" };
    if (parsed.username || parsed.password) return { url: "", ok: false, reason: "安全拦截：远程图片 URL 不允许携带内嵌账号密码" };
    let decodedPath: string;
    try { decodedPath = decodeURIComponent(parsed.pathname); } catch { return { url: "", ok: false, reason: "远程图片 URL 路径编码无效" }; }
    if (expectedBasePath) {
      const prefix = expectedBasePath.endsWith("/") ? expectedBasePath : `${expectedBasePath}/`;
      if (!parsed.pathname.startsWith(prefix)) {
        return { url: "", ok: false, reason: "安全拦截：远程图片路径越出允许的 URL 前缀" };
      }
    }
    const lastSegment = decodedPath.split("/").pop() ?? "";
    const ext = /\.([a-z0-9]+)$/i.exec(lastSegment)?.[1]?.toLowerCase() ?? "";
    if (!ext || lastSegment.slice(0, -(ext.length + 1)).length === 0 || !exts.includes(ext)) {
      return { url: "", ok: false, reason: `扩展名 ${ext ? `.${ext}` : "(无)"} 不是支持的图片格式` };
    }
    return { url: parsed.toString(), ok: true };
  };

  if (/^data:/i.test(raw)) {
    const mimeMatch = /^data:image\/([a-z0-9.+-]+)/i.exec(raw);
    const dataMime = mimeMatch?.[1]?.toLowerCase() ?? "";
    if (!dataMime || dataMime === "svg+xml" || dataMime === "xml") {
      return { url: "", ok: false, reason: "安全拦截：不允许非位图 data:image（SVG 可内嵌脚本）" };
    }
    const mimeAllowed = exts.includes(dataMime) || (dataMime === "jpeg" && exts.includes("jpg")) || (dataMime === "jpg" && exts.includes("jpeg"));
    if (!mimeAllowed || !/^data:image\/[a-z0-9.+-]+(?:;charset=[a-z0-9-]+)?;base64,[a-z0-9+/=\s]+$/i.test(raw)) {
      return { url: "", ok: false, reason: "data URL 必须是受支持位图格式的合法 base64 数据" };
    }
    return { url: raw, ok: true };
  }
  if (/^https?:\/\//i.test(raw)) return checkRemoteUrl(raw);

  if (/[\0\r\n]/.test(raw)) return { url: "", ok: false, reason: "安全拦截：图片路径包含非法控制字符" };
  let decodedRaw: string;
  try { decodedRaw = decodeURIComponent(raw); } catch { return { url: "", ok: false, reason: "安全拦截：图片路径编码无效" }; }
  if (/[\0\r\n]/.test(decodedRaw)) return { url: "", ok: false, reason: "安全拦截：图片路径包含非法控制字符" };

  const isUncInput = /^\\\\/.test(decodedRaw);
  const normalizedInput = decodedRaw.replace(/\\/g, "/");
  // file:、blob:、vbscript:、javascript:、data: 等任何非盘符协议一律拒绝；同时拦截编码后的协议头。
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(decodedRaw) && !/^[A-Za-z]:\//.test(normalizedInput)) {
    return { url: "", ok: false, reason: "安全拦截：不允许 file/脚本等本地或危险协议" };
  }
  // 原始 // 或解码后由 %2F%2F 变成的 // 都视为协议相对 URL 并拒绝；Windows 反斜杠 UNC 网络路径单独按显式网络路径处理。
  if (normalizedInput.startsWith("//") && !isUncInput) {
    return { url: "", ok: false, reason: "安全拦截：不允许 // 开头的协议相对地址，请写完整 https:// URL" };
  }
  if (decodedRaw.includes("?") || decodedRaw.includes("#")) {
    return { url: "", ok: false, reason: "安全拦截：本地图片路径不支持查询串或 # 片段" };
  }

  const segments = normalizedInput.split("/");
  if (segments.some((s) => s === "..")) return { url: "", ok: false, reason: "安全拦截：图片路径不允许包含 .. 目录穿越" };
  const lastSegment = segments[segments.length - 1] ?? "";
  const ext = /\.([a-z0-9]+)$/i.exec(lastSegment)?.[1]?.toLowerCase() ?? "";
  if (!ext || lastSegment.slice(0, -(ext.length + 1)).length === 0 || !exts.includes(ext)) {
    return { url: "", ok: false, reason: ext ? `扩展名 .${ext} 不是支持的图片格式` : "本地图片路径缺少有效扩展名" };
  }

  const explicitUrlPrefix = opts.urlPrefix?.trim() ?? "";
  const configuredBase = explicitUrlPrefix || (opts.baseDir ?? "").trim();
  const isAbsoluteLocal = isUncInput || /^[A-Za-z]:\//.test(normalizedInput) || normalizedInput.startsWith("/");
  if (isUncInput && !/^\\\\[^\\/]+\\[^\\/]+/.test(decodedRaw)) {
    return { url: "", ok: false, reason: "安全拦截：UNC 网络路径必须包含服务器与共享目录" };
  }
  if (configuredBase && /^[A-Za-z][A-Za-z0-9+.-]*:/.test(configuredBase) && !/^[A-Za-z]:[\\/]/.test(configuredBase) && !/^https?:\/\//i.test(configuredBase)) {
    return { url: "", ok: false, reason: "配置的图片根目录协议无效" };
  }

  if (configuredBase && /^https?:\/\//i.test(configuredBase)) {
    if (isAbsoluteLocal) {
      // 绝对本地路径不拼到 URL 根目录下（如 C:/... 或 //nas/...），直接拒绝混用。
      return { url: "", ok: false, reason: "安全拦截：本地绝对路径不能与远程 urlPrefix/baseDir 混用" };
    }
    try {
      const baseUrl = new URL(configuredBase.endsWith("/") ? configuredBase : `${configuredBase}/`);
      const target = new URL(normalizedInput, baseUrl);
      return checkRemoteUrl(target.toString(), baseUrl.pathname);
    } catch {
      return { url: "", ok: false, reason: "远程 urlPrefix/baseDir 格式无效" };
    }
  }

  const rawNorm = normalizeImagePath(normalizedInput);
  if (rawNorm.escaped) return { url: "", ok: false, reason: "安全拦截：图片路径越界" };
  let path: string;
  if (configuredBase) {
    const baseNorm = normalizeImagePath(configuredBase.replace(/\\/g, "/"));
    if (baseNorm.escaped) return { url: "", ok: false, reason: "配置的图片根目录无效" };
    const baseCmp = baseNorm.path.replace(/\/+$/, "").toLowerCase();
    const joined = isAbsoluteLocal
      ? rawNorm
      : normalizeImagePath(`${baseNorm.path.replace(/\/+$/, "")}/${normalizedInput.replace(/^\/+/, "")}`);
    const cmp = joined.path.toLowerCase();
    if (joined.escaped || (cmp !== baseCmp && !cmp.startsWith(`${baseCmp}/`))) {
      return { url: "", ok: false, reason: "安全拦截：图片路径越出允许的根目录" };
    }
    path = joined.path;
  } else {
    path = rawNorm.path;
  }
  // 反斜杠 UNC 保持 Windows 网络路径形式，绝不返回 // 协议相对 URL。
  return { url: isUncInput ? `\\\\${path.replace(/^\/+/, "").replace(/\//g, "\\")}` : encodeURI(path), ok: true };
}

/** #206 彩色机专色参考调色板（通用命名色样，屏幕近似值；不含任何厂商色卡数据库或商标色号映射）。 */
export interface SpotColor { code: string; name: string; hex: string; cmyk: [number, number, number, number]; channel: string }
export const SPOT_COLOR_LIBRARY: readonly SpotColor[] = [
  { code: "SPOT-RED-186", name: "专红 186", hex: "#C8102E", cmyk: [0, 92, 77, 22], channel: "Spot1_Red186" },
  { code: "SPOT-RED-485", name: "鲜红 485", hex: "#DA291C", cmyk: [0, 82, 88, 15], channel: "Spot2_Red485" },
  { code: "SPOT-BLUE-286", name: "专蓝 286", hex: "#0033A0", cmyk: [100, 67, 0, 37], channel: "Spot3_Blue286" },
  { code: "SPOT-BLUE-2728", name: "群青 2728", hex: "#0047BB", cmyk: [97, 62, 0, 27], channel: "Spot4_Blue2728" },
  { code: "SPOT-REFLEX", name: "深蓝 Reflex", hex: "#001489", cmyk: [100, 89, 0, 46], channel: "Spot5_Reflex" },
  { code: "SPOT-YELLOW-101", name: "柠檬黄 101", hex: "#F7EA48", cmyk: [0, 5, 70, 3], channel: "Spot6_Yellow101" },
  { code: "SPOT-YELLOW-109", name: "铬黄 109", hex: "#FFD100", cmyk: [0, 18, 100, 0], channel: "Spot7_Yellow109" },
  { code: "SPOT-ORANGE-021", name: "标准橙 021", hex: "#FE5000", cmyk: [0, 69, 100, 0], channel: "Spot8_Orange021" },
  { code: "SPOT-GREEN-347", name: "翠绿 347", hex: "#009A44", cmyk: [85, 0, 88, 6], channel: "Spot9_Green347" },
  { code: "SPOT-PURPLE-2592", name: "紫罗兰 2592", hex: "#9B26B6", cmyk: [54, 96, 0, 0], channel: "Spot10_Purple" },
  { code: "SPOT-BROWN-419", name: "深棕 419", hex: "#3E2A14", cmyk: [20, 55, 78, 80], channel: "Spot11_Brown" },
  { code: "SPOT-BLACK", name: "特黑", hex: "#101820", cmyk: [80, 75, 70, 95], channel: "Spot12_Black" },
  { code: "SPOT-GRAY-4", name: "冷灰 4", hex: "#BBBCBC", cmyk: [0, 0, 0, 26], channel: "Spot13_Gray4" },
  { code: "SPOT-GRAY-11", name: "冷灰 11", hex: "#53565A", cmyk: [0, 0, 0, 67], channel: "Spot14_Gray11" },
  { code: "SPOT-CYAN", name: "专青 CYAN", hex: "#00AEEF", cmyk: [100, 0, 0, 0], channel: "Spot15_Cyan" },
  { code: "SPOT-MAGENTA", name: "专洋红 MAGENTA", hex: "#EC008C", cmyk: [0, 100, 0, 0], channel: "Spot16_Magenta" },
];

export function searchSpotColors(query: string): SpotColor[] {
  const q = query.trim().toLowerCase();
  if (!q) return SPOT_COLOR_LIBRARY.slice();
  return SPOT_COLOR_LIBRARY.filter((s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.channel.toLowerCase().includes(q) || s.hex.toLowerCase() === q);
}

/** #207 CMYK 与 RGB 双色彩空间 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const c = hex.replace("#", "").trim();
  const full = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  return { r: parseInt(full.slice(0, 2) || "0", 16) || 0, g: parseInt(full.slice(2, 4) || "0", 16) || 0, b: parseInt(full.slice(4, 6) || "0", 16) || 0 };
}
export function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0").toUpperCase();
  return `#${h(r)}${h(g)}${h(b)}`;
}
export function rgbToCmyk(r: number, g: number, b: number): { c: number; m: number; y: number; k: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round((1 - rn - k) / (1 - k) * 1000) / 10,
    m: Math.round((1 - gn - k) / (1 - k) * 1000) / 10,
    y: Math.round((1 - bn - k) / (1 - k) * 1000) / 10,
    k: Math.round(k * 1000) / 10,
  };
}
export function cmykToRgb(c: number, m: number, y: number, k: number): string {
  const cn = c / 100, mn = m / 100, yn = y / 100, kn = k / 100;
  return rgbToHex(255 * (1 - cn) * (1 - kn), 255 * (1 - mn) * (1 - kn), 255 * (1 - yn) * (1 - kn));
}

/** #208 ICC 色彩特性文件嵌入：真实 ICC 二进制头校验（128 字节头 + 'acsp' 签名） */
export interface IccValidation { valid: boolean; sizeBytes: number; deviceClass: string; colorSpace: string; versionMajor: number; manufacturer: string; error?: string }
export function validateIccProfile(bytes: Uint8Array): IccValidation {
  if (bytes.length < 128) return { valid: false, sizeBytes: bytes.length, deviceClass: "", colorSpace: "", versionMajor: 0, manufacturer: "", error: "文件小于 128 字节最小 ICC 头长度" };
  const u32 = (o: number) => (((bytes[o] ?? 0) << 24) | ((bytes[o + 1] ?? 0) << 16) | ((bytes[o + 2] ?? 0) << 8) | (bytes[o + 3] ?? 0)) >>> 0;
  const str4 = (o: number) => String.fromCharCode(bytes[o] ?? 32, bytes[o + 1] ?? 32, bytes[o + 2] ?? 32, bytes[o + 3] ?? 32).trim();
  const declaredSize = u32(0);
  const sig = str4(36);
  if (sig !== "acsp") return { valid: false, sizeBytes: bytes.length, deviceClass: str4(12), colorSpace: str4(16), versionMajor: (bytes[8] ?? 0), manufacturer: str4(48), error: "缺少 ICC 签名 'acsp'（偏移 36 字节），不是合法 ICC profile" };
  const versionMajor = bytes[8] ?? 0;
  if (declaredSize !== bytes.length) return { valid: false, sizeBytes: bytes.length, deviceClass: str4(12), colorSpace: str4(16), versionMajor, manufacturer: str4(48), error: `ICC 声明长度 ${declaredSize} 与实际文件字节数 ${bytes.length} 不一致（文件可能损坏或被截断）` };
  return { valid: true, sizeBytes: bytes.length, deviceClass: str4(12), colorSpace: str4(16), versionMajor, manufacturer: str4(48) };
}

export interface EmbeddedIccMeta { fileName: string; sizeBytes: number; colorSpace: string; deviceClass: string; sha256Prefix: string; purpose: string }
export function describeIccPurpose(deviceClass: string, colorSpace: string): string {
  const cls = deviceClass.toUpperCase();
  if (cls === "PRTR" || cls === "OUTP") return `输出打印色彩特性（${colorSpace} 空间）：用于 CMYK/专色软打样与色彩匹配渲染`;
  if (cls === "MNT" || cls === "DISP") return `显示器特性（${colorSpace} 空间）：用于屏幕预览色准校准`;
  if (cls === "SCNR") return `扫描仪输入特性（${colorSpace} 空间）`;
  return `色彩空间特性（${colorSpace}）`;
}

/** #209 多通道白色底墨 White underbase */
export interface WhiteUnderbaseConfig { enabled: boolean; chokeMm: number; opacityPct: number; applyUnderColoredAreasOnly: boolean }
export function planWhiteUnderbasePass(cfg: WhiteUnderbaseConfig, baseColorHex: string): {
  layers: { order: number; channel: string; fillHex: string; opacityPct: number; shrinkMm: number; role: string }[];
  note: string;
} {
  const cmyk = rgbToCmyk(hexToRgb(baseColorHex).r, hexToRgb(baseColorHex).g, hexToRgb(baseColorHex).b);
  if (!cfg.enabled) return { layers: [], note: "未启用白墨底涂，仅在有色底色承印物上喷印彩墨可能偏色" };
  const op = Math.max(10, Math.min(100, cfg.opacityPct));
  const layers = [
    { order: 1, channel: "White (Underbase)", fillHex: "#FFFFFF", opacityPct: op, shrinkMm: Math.max(0, cfg.chokeMm), role: "先打白墨打底，确保深色/透明标签纸上彩色墨发色鲜艳" },
    { order: 2, channel: "Process CMYK", fillHex: baseColorHex, opacityPct: 100, shrinkMm: 0, role: `再打 CMYK 彩墨（等效 C${cmyk.c} M${cmyk.m} Y${cmyk.y} K${cmyk.k}），白底收缩 ${cfg.chokeMm}mm 防边缘露白${cfg.applyUnderColoredAreasOnly ? "（仅在有彩墨覆盖区域生成白墨）" : "（整图生成白墨底）"}` },
  ];
  return { layers, note: "白墨通道独立分色输出，打印顺序固定为白墨层 → 彩色层" };
}

/** #210 叠印与套印偏移补偿（陷印 Choke/Spread） */
export interface TrapConfig { enabled: boolean; mode: "spread" | "choke"; widthMm: number; strokeOverprint: boolean; darkIntoLightRule: boolean }
export function computeTrapSettings(cfg: TrapConfig, dpi: number, objectFillHex: string): {
  trapWidthDots: number; strokeWidthMm: number; overprintFill: boolean; recommendation: string;
} {
  const { r, g, b } = hexToRgb(objectFillHex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const trapWidthDots = cfg.enabled ? Math.max(1, Math.round(cfg.widthMm * dpi / 25.4)) : 0;
  // 陷印原则：浅色向深色扩边（Spread）或深色向内收缩（Choke）；深背景色对象本身通常保留叠印黑字
  const isDarkFill = lum < 0.35;
  return {
    trapWidthDots,
    strokeWidthMm: trapWidthDots > 0 ? Math.round((trapWidthDots * 25.4 / dpi) * 2 * 100) / 100 : 0,
    overprintFill: cfg.strokeOverprint || (cfg.darkIntoLightRule && isDarkFill),
    recommendation: !cfg.enabled ? "陷印未开启：多色套印存在细微套准偏差（0.05–0.15mm）时交界可能露白边"
      : cfg.mode === "spread"
        ? `扩边 Spread：为当前对象生成外扩 ${cfg.widthMm}mm（${trapWidthDots} 点）叠印描边，向相邻深色区域扩展`
        : `内缩 Choke：将内部填充向内收缩 ${cfg.widthMm}mm（${trapWidthDots} 点）减少叠印边缘重叠晕色`,
  };
}

/** #211 图形像素对齐提示：对象边缘是否落在打印物理点阵整数格上 */
export function checkPixelAlignment(xMm: number, yMm: number, wMm: number, hMm: number, dpmm: number): {
  xDot: number; yDot: number; wDot: number; hDot: number;
  fracXDot: number; fracYDot: number; aligned: boolean; hint: string; snapXMm: number; snapYMm: number;
} {
  const dotMm = 1 / Math.max(0.1, dpmm);
  const fx = xMm / dotMm, fy = yMm / dotMm;
  const nearInt = (v: number) => Math.abs(v - Math.round(v)) < 1e-4;
  const aligned = nearInt(fx) && nearInt(fy);
  const fxDist = Math.abs(fx - Math.round(fx)) * dotMm;
  const fyDist = Math.abs(fy - Math.round(fy)) * dotMm;
  const snapXMm = Math.round(Math.round(fx) * dotMm * 1000) / 1000;
  const snapYMm = Math.round(Math.round(fy) * dotMm * 1000) / 1000;
  return {
    xDot: fx, yDot: fy, wDot: wMm / dotMm, hDot: hMm / dotMm,
    fracXDot: Math.round((fx - Math.floor(fx)) * 100) / 100,
    fracYDot: Math.round((fy - Math.floor(fy)) * 100) / 100,
    aligned,
    hint: aligned ? "已对齐物理点阵整数格（1 dot 不跨点抖动，细线最锐利）" : `偏离整点网格：X 偏差 ${(fxDist * 1000).toFixed(0)}µm、Y 偏差 ${(fyDist * 1000).toFixed(0)}µm（细线边缘可能出现 1 dot 灰度抖动）`,
    snapXMm, snapYMm,
  };
}

/** #213 方向键 / Ctrl 1 物理点微移 */
export function computeKeyboardNudge(key: string, opts: { ctrlKey: boolean; shiftKey: boolean; dpmm: number }): { dxMm: number; dyMm: number; modeLabel: string } | null {
  const dotMm = 1 / Math.max(0.1, opts.dpmm);
  const stepMm = opts.ctrlKey ? dotMm : opts.shiftKey ? 10 * dotMm : Math.max(dotMm, 0.5);
  const modeLabel = opts.ctrlKey ? "Ctrl+方向键：精移 1 物理点 (1 dot)" : opts.shiftKey ? "Shift+方向键：大步移动 10 dots" : "方向键：常规步距移动";
  switch (key) {
    case "ArrowLeft": return { dxMm: -stepMm, dyMm: 0, modeLabel };
    case "ArrowRight": return { dxMm: stepMm, dyMm: 0, modeLabel };
    case "ArrowUp": return { dxMm: 0, dyMm: -stepMm, modeLabel };
    case "ArrowDown": return { dxMm: 0, dyMm: stepMm, modeLabel };
    default: return null;
  }
}

/** #214 背景整页底图导入与一键隐藏 */
export interface PageBackgroundPlate { enabled: boolean; hidden: boolean; dataUrl: string; opacityPct: number; fileName: string }
export function resolveBackgroundRender(bg: PageBackgroundPlate | null): { visible: boolean; opacity: number; zIndex: number; pointerEvents: "none"; note: string } {
  if (!bg || !bg.enabled || !bg.dataUrl) return { visible: false, opacity: 0, zIndex: -1000, pointerEvents: "none", note: "无整页底图" };
  return {
    visible: !bg.hidden,
    opacity: Math.max(5, Math.min(100, bg.opacityPct)) / 100,
    zIndex: -1000,
    pointerEvents: "none",
    note: bg.hidden ? `底图已隐藏（文件 ${bg.fileName} 仍保留，可随时一键显示恢复）` : `整页底图显示中：固定最底层 zIndex=-1000，不响应鼠标框选与移动，不遮挡对象交互`,
  };
}
