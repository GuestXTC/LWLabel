import type { MonoRaster } from "./labelRaster";

/** Per-device calibration values. They live in the webview profile, never in a
 *  template file, so the same design can move between printers safely. */
export interface PrinterOverride {
  offsetXMm: number;
  offsetYMm: number;
  density?: number;
  speed?: number;
  calibratedAt?: number;
}

export interface CalibrationMeasurement {
  /** Physical distance from the label's left edge to the printed border, in mm. */
  leftMm: number;
  /** Physical distance from the label's top edge to the printed border, in mm. */
  topMm: number;
}

export const DEFAULT_TEST_PAGE_MARGIN_MM = 5;
export const MAX_OFFSET_MM = 50;
const STORAGE_KEY = "lwlabel.printerOverrides.v1";

const round1 = (n: number): number => Math.round(n * 10) / 10;
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

export function localPrinterOverrideKey(printer: string): string {
  return `local:${printer.trim().toLowerCase()}`;
}

export function networkPrinterOverrideKey(host: string, port: number): string {
  return `net:${host.trim().toLowerCase()}:${port}`;
}

export function emptyOverride(): PrinterOverride {
  return { offsetXMm: 0, offsetYMm: 0 };
}

function readAll(): Record<string, PrinterOverride> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, PrinterOverride>;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, PrinterOverride>): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // A full or disabled storage must not break printing.
  }
}

function normalize(raw: Partial<PrinterOverride> | undefined): PrinterOverride {
  const x = Number(raw?.offsetXMm);
  const y = Number(raw?.offsetYMm);
  const out: PrinterOverride = {
    offsetXMm: Number.isFinite(x) ? round1(clamp(x, -MAX_OFFSET_MM, MAX_OFFSET_MM)) : 0,
    offsetYMm: Number.isFinite(y) ? round1(clamp(y, -MAX_OFFSET_MM, MAX_OFFSET_MM)) : 0,
  };
  if (typeof raw?.density === "number" && Number.isFinite(raw.density)) {
    out.density = Math.round(clamp(raw.density, 0, 15));
  }
  if (typeof raw?.speed === "number" && Number.isFinite(raw.speed)) {
    out.speed = Math.round(clamp(raw.speed, 1, 20));
  }
  if (typeof raw?.calibratedAt === "number" && Number.isFinite(raw.calibratedAt)) {
    out.calibratedAt = raw.calibratedAt;
  }
  return out;
}

export function getPrinterOverride(key: string): PrinterOverride {
  return normalize(readAll()[key]);
}

export function savePrinterOverride(key: string, value: PrinterOverride): PrinterOverride {
  const normalized = normalize({ ...value, calibratedAt: value.calibratedAt ?? Date.now() });
  const all = readAll();
  all[key] = normalized;
  writeAll(all);
  return normalized;
}

export function clearPrinterOverride(key: string): void {
  const all = readAll();
  if (!(key in all)) return;
  const next: Record<string, PrinterOverride> = {};
  for (const [k, v] of Object.entries(all)) {
    if (k !== key) next[k] = v;
  }
  writeAll(next);
}

/** Calibration measurement -> offset. The border is printed at `marginMm`
 *  from the logical edge; if it landed at 3 mm instead of 5 mm, content must
 *  move 2 mm right/down, hence `margin - measured`, added to the current offset. */
export function computeCalibrationOffset(
  current: Pick<PrinterOverride, "offsetXMm" | "offsetYMm">,
  measured: CalibrationMeasurement,
  marginMm = DEFAULT_TEST_PAGE_MARGIN_MM,
): Pick<PrinterOverride, "offsetXMm" | "offsetYMm"> {
  const left = Math.max(0, Number.isFinite(measured.leftMm) ? measured.leftMm : marginMm);
  const top = Math.max(0, Number.isFinite(measured.topMm) ? measured.topMm : marginMm);
  return {
    offsetXMm: round1(clamp(current.offsetXMm + marginMm - left, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
    offsetYMm: round1(clamp(current.offsetYMm + marginMm - top, -MAX_OFFSET_MM, MAX_OFFSET_MM)),
  };
}

export function mmToDotsAtDpi(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi);
}

/** Positive dx/dy moves ink right/down; negative values clip at the label edge. */
export function shiftMono(raster: MonoRaster, dx: number, dy: number): MonoRaster {
  const xShift = Math.round(dx);
  const yShift = Math.round(dy);
  if (xShift === 0 && yShift === 0) return raster;
  const stride = Math.ceil(raster.width / 8);
  const mono = new Uint8Array(stride * raster.height);
  for (let y = 0; y < raster.height; y++) {
    const sy = y - yShift;
    if (sy < 0 || sy >= raster.height) continue;
    for (let x = 0; x < raster.width; x++) {
      const sx = x - xShift;
      if (sx < 0 || sx >= raster.width) continue;
      if (((raster.mono[sy * stride + (sx >> 3)] ?? 0) & (0x80 >> (sx & 7))) === 0) continue;
      mono[y * stride + (x >> 3)] = (mono[y * stride + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
    }
  }
  return { width: raster.width, height: raster.height, mono };
}

/** Applies a device offset to generated ZPL without changing the stored design.
 *  `^FO`/`^FT` are field origins; shifting every field is equivalent to moving
 *  the label's ink and works for negative offsets too (clamped at the head's origin). */
export function applyZplOffset(zpl: string, dxDots: number, dyDots: number): string {
  const dx = Math.round(dxDots);
  const dy = Math.round(dyDots);
  if (dx === 0 && dy === 0) return zpl;
  return zpl.replace(/\^(FO|FT)(-?\d+),(-?\d+)/g, (_all, cmd: string, x: string, y: string) => {
    const nx = Math.max(0, Number(x) + dx);
    const ny = Math.max(0, Number(y) + dy);
    return `^${cmd}${nx},${ny}`;
  });
}

/** Converts a raster to `^GFA` hex bytes. 1 = black ink, MSB first. */
export function zplFromMono(raster: MonoRaster): string {
  const stride = Math.ceil(raster.width / 8);
  const total = stride * raster.height;
  let hex = "";
  for (let i = 0; i < total; i++) hex += (raster.mono[i] ?? 0).toString(16).padStart(2, "0").toUpperCase();
  return `^XA\n^PW${raster.width}\n^LL${raster.height}\n^LH0,0\n^FO0,0^GFA,${total},${total},${stride},${hex}^FS\n^XZ\n`;
}