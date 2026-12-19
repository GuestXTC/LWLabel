import type { MonoRaster } from "./labelRaster";
import { dotsAt } from "./localBitmap";
import { mmToDotsAtDpi } from "./printerOverrides";
import { DEFAULT_TEST_PAGE_MARGIN_MM } from "./printerOverrides";

export interface TestPageOptions {
  widthMm: number;
  heightMm: number;
  dpi: number;
  profileLabel?: string;
  protocol?: string;
  offsetXMm?: number;
  offsetYMm?: number;
}

export interface TestPage {
  raster: MonoRaster;
  /** Vector rendering of the exact dot raster — UI preview only, never printed. */
  svg: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  marginMm: number;
}

const FONT: Record<string, readonly string[]> = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "~": ["00000", "01000", "10101", "00010", "00000", "00000", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
};

class BitmapCanvas {
  readonly width: number;
  readonly height: number;
  readonly mono: Uint8Array;
  private readonly stride: number;

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.stride = Math.ceil(this.width / 8);
    this.mono = new Uint8Array(this.stride * this.height);
  }

  dot(x: number, y: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    this.mono[py * this.stride + (px >> 3)] = (this.mono[py * this.stride + (px >> 3)] ?? 0) | (0x80 >> (px & 7));
  }

  rect(x: number, y: number, w: number, h: number, thickness = 1): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = Math.round(x + w - 1);
    const y1 = Math.round(y + h - 1);
    const t = Math.max(1, Math.round(thickness));
    for (let k = 0; k < t; k++) {
      for (let px = x0 + k; px <= x1 - k; px++) {
        this.dot(px, y0 + k);
        this.dot(px, y1 - k);
      }
      for (let py = y0 + k; py <= y1 - k; py++) {
        this.dot(x0 + k, py);
        this.dot(x1 - k, py);
      }
    }
  }

  fill(x: number, y: number, w: number, h: number): void {
    for (let py = Math.round(y); py < Math.round(y + h); py++) {
      for (let px = Math.round(x); px < Math.round(x + w); px++) this.dot(px, py);
    }
  }

  line(x0: number, y0: number, x1: number, y1: number): void {
    let ax = Math.round(x0);
    let ay = Math.round(y0);
    const bx = Math.round(x1);
    const by = Math.round(y1);
    const dx = Math.abs(bx - ax);
    const sx = ax < bx ? 1 : -1;
    const dy = -Math.abs(by - ay);
    const sy = ay < by ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.dot(ax, ay);
      if (ax === bx && ay === by) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ax += sx;
      }
      if (e2 <= dx) {
        err += dx;
        ay += sy;
      }
    }
  }

  text(x: number, y: number, value: string, scale: number): void {
    const s = Math.max(1, Math.round(scale));
    let cursor = Math.round(x);
    const top = Math.round(y);
    for (const ch of value.toUpperCase()) {
      const glyph = FONT[ch] ?? FONT["?"] ?? [];
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row] ?? "";
        for (let col = 0; col < 5; col++) {
          if (bits[col] !== "1") continue;
          this.fill(cursor + col * s, top + row * s, s, s);
        }
      }
      cursor += 6 * s;
    }
  }

  toRaster(): MonoRaster {
    return { width: this.width, height: this.height, mono: this.mono };
  }
}

function patternFill(canvas: BitmapCanvas, x: number, y: number, size: number, mode: "checker" | "stripes" | "sparse" | "solid"): void {
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const ink =
        mode === "solid"
          ? true
          : mode === "checker"
            ? ((px >> 1) + (py >> 1)) % 2 === 0
            : mode === "stripes"
              ? px % 4 < 2
              : px % 4 === 0 && py % 4 === 0;
      if (ink) canvas.dot(x + px, y + py);
    }
  }
}

function buildRaster(opts: TestPageOptions): { canvas: BitmapCanvas } {
  const dpi = Math.max(100, Math.round(opts.dpi || 203));
  const widthMm = Math.max(10, Number(opts.widthMm) || 50);
  const heightMm = Math.max(10, Number(opts.heightMm) || 40);
  const { width, height } = dotsAt(dpi, widthMm, heightMm);
  const canvas = new BitmapCanvas(width, height);
  const mm = (v: number): number => Math.max(1, Math.round((v / 25.4) * dpi));
  const margin = mm(DEFAULT_TEST_PAGE_MARGIN_MM);
  const dx = mmToDotsAtDpi(opts.offsetXMm ?? 0, dpi);
  const dy = mmToDotsAtDpi(opts.offsetYMm ?? 0, dpi);
  const left = margin + dx;
  const top = margin + dy;
  const right = width - margin + dx;
  const bottom = height - margin + dy;
  const bw = right - left;
  const bh = bottom - top;

  // pbmpage-inspired frame: single-dot outer rule (scaling/clipping), thick
  // corner brackets (head alignment), ruler ticks (mm scale), center cross and
  // diagonals (aspect ratio).
  canvas.rect(left, top, bw, bh, 1);
  const bracket = Math.max(6, mm(4));
  for (const [cx, cy, sx, sy] of [
    [left, top, 1, 1],
    [right, top, -1, 1],
    [left, bottom, 1, -1],
    [right, bottom, -1, -1],
  ] as const) {
    for (let k = 0; k < 3; k++) {
      canvas.line(cx + sx * k, cy, cx + sx * bracket, cy);
      canvas.line(cx, cy + sy * k, cx, cy + sy * bracket);
    }
  }

  const tickLen = (i: number): number => (i % 5 === 0 ? Math.max(5, mm(2.5)) : Math.max(2, mm(1)));
  const topTicks = Math.max(0, Math.min(100, Math.floor(bw / mm(1))));
  for (let i = 0; i <= topTicks; i++) {
    const x = left + mm(i);
    if (x > right) break;
    const len = tickLen(i);
    for (let k = 1; k <= len; k++) {
      canvas.dot(x, top + k);
      canvas.dot(x, bottom - k);
    }
  }
  const sideTicks = Math.max(0, Math.min(100, Math.floor(bh / mm(1))));
  for (let i = 0; i <= sideTicks; i++) {
    const y = top + mm(i);
    if (y > bottom) break;
    const len = tickLen(i);
    for (let k = 1; k <= len; k++) {
      canvas.dot(left + k, y);
      canvas.dot(right - k, y);
    }
  }

  const cx = left + Math.round(bw / 2);
  const cy = top + Math.round(bh / 2);
  const crossX = Math.max(4, Math.round(bw * 0.18));
  const crossY = Math.max(4, Math.round(bh * 0.18));
  canvas.line(cx - crossX, cy, cx + crossX, cy);
  canvas.line(cx, cy - crossY, cx, cy + crossY);
  canvas.rect(cx - mm(3), cy - mm(3), mm(6), mm(6), 1);
  const diag = Math.max(6, Math.round(Math.min(bw, bh) * 0.16));
  canvas.line(cx - diag, cy - diag, cx + diag, cy + diag);
  canvas.line(cx - diag, cy + diag, cx + diag, cy - diag);

  // Header sits in the top-left corner, clear of the center pattern.
  const textScale = dpi >= 300 ? 3 : 2;
  const lineStep = 7 * textScale + Math.max(4, mm(1));
  const tx = left + mm(4);
  const ty = top + mm(4);
  const compact = bh < mm(28);
  const profile = (opts.profileLabel ?? "GENERIC").slice(0, compact ? 16 : 24);
  const protocol = (opts.protocol ?? "ZPL").toUpperCase();
  const header = compact
    ? [
        "LWLABEL TEST",
        `${dpi}DPI ${widthMm}X${heightMm}MM ${protocol}`,
      ]
    : [
        "LWLABEL TEST",
        `PROFILE ${profile}`,
        `${dpi}DPI ${widthMm}X${heightMm}MM ${protocol}`,
        `OFFSET X${(opts.offsetXMm ?? 0).toFixed(1)} Y${(opts.offsetYMm ?? 0).toFixed(1)}`,
      ];
  header.forEach((line, i) => {
    canvas.text(tx, ty + i * lineStep, line, textScale);
  });

  // Bottom-left 8 mm square with a 2 mm inner square: exact mm calibration.
  const sq = Math.max(6, mm(compact ? 5 : 8));
  const sqX = left + mm(4);
  const sqY = Math.max(ty + header.length * lineStep + mm(2), bottom - mm(4) - sq);
  if (sqY + sq <= bottom) {
    canvas.rect(sqX, sqY, sq, sq, 1);
    const inner = Math.max(2, Math.round(sq / 4));
    canvas.rect(sqX + inner, sqY + inner, sq - inner * 2, sq - inner * 2, 1);
    canvas.dot(sqX + Math.round(sq / 2), sqY + Math.round(sq / 2));
  }

  // Bottom-right resolution swatches: checker, stripes, sparse, solid.
  const sw = Math.max(4, mm(compact ? 3.5 : 4.5));
  const gap = Math.max(2, mm(1));
  const modes = ["checker", "stripes", "sparse", "solid"] as const;
  let sx = right - mm(4) - (sw * modes.length + gap * (modes.length - 1));
  const sy = bottom - mm(4) - sw;
  if (sx > tx && sy > ty) {
    for (const mode of modes) {
      canvas.rect(sx - 1, sy - 1, sw + 2, sw + 2, 1);
      patternFill(canvas, sx, sy, sw, mode);
      sx += sw + gap;
    }
  }

  return { canvas };
}

function svgFromRaster(raster: MonoRaster): string {
  const stride = Math.ceil(raster.width / 8);
  const rects: string[] = [];
  for (let y = 0; y < raster.height; y++) {
    let runStart = -1;
    for (let x = 0; x <= raster.width; x++) {
      const ink = x < raster.width && (((raster.mono[y * stride + (x >> 3)] ?? 0) & (0x80 >> (x & 7))) !== 0);
      if (ink && runStart < 0) runStart = x;
      if (!ink && runStart >= 0) {
        rects.push(`<rect x="${runStart}" y="${y}" width="${x - runStart}" height="1"/>`);
        runStart = -1;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${raster.width} ${raster.height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#111">${rects.join("")}</g></svg>`;
}

/** Builds the diagnostic label at exact target-head dots. Geometry is emitted
 *  as integer pixels; the SVG is only a crisp preview of those same pixels. */
export function buildTestPage(opts: TestPageOptions): TestPage {
  const { canvas } = buildRaster(opts);
  const raster = canvas.toRaster();
  const dpi = Math.max(100, Math.round(opts.dpi || 203));
  return {
    raster,
    svg: svgFromRaster(raster),
    widthMm: Math.max(10, Number(opts.widthMm) || 50),
    heightMm: Math.max(10, Number(opts.heightMm) || 40),
    dpi,
    marginMm: DEFAULT_TEST_PAGE_MARGIN_MM,
  };
}

export function testPagePreviewUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}