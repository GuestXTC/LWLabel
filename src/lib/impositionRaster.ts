import type { PdfPage } from "@lwlabel/core/lib/pdfWriter";
import {
  planImpositionRun,
  type ImpositionPlan,
  type ImpositionRequest,
  type ImpositionRun,
} from "@lwlabel/core/lib/imposition";

const getBit = (mono: Uint8Array, width: number, x: number, y: number): boolean => {
  const stride = Math.ceil(width / 8);
  return ((mono[y * stride + (x >> 3)] ?? 0) & (0x80 >> (x & 7))) !== 0;
};

const setBit = (mono: Uint8Array, width: number, x: number, y: number): void => {
  const stride = Math.ceil(width / 8);
  mono[y * stride + (x >> 3)] = (mono[y * stride + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
};

/** Copies one 1-bit label raster into the sheet raster. A 90° placement rotates clockwise. */
function blitLabel(
  sheet: Uint8Array,
  sheetWidth: number,
  sheetHeight: number,
  label: PdfPage,
  left: number,
  top: number,
  rotation: 0 | 90,
): void {
  const tileWidth = rotation === 90 ? label.height : label.width;
  const tileHeight = rotation === 90 ? label.width : label.height;
  for (let sy = 0; sy < label.height; sy++) {
    for (let sx = 0; sx < label.width; sx++) {
      if (!getBit(label.mono, label.width, sx, sy)) continue;
      const dx = rotation === 90 ? label.height - 1 - sy : sx;
      const dy = rotation === 90 ? sx : sy;
      const x = left + dx;
      const y = top + dy;
      if (x < 0 || y < 0 || x >= tileWidth + left || y >= tileHeight + top) continue;
      if (x >= sheetWidth || y >= sheetHeight) continue;
      setBit(sheet, sheetWidth, x, y);
    }
  }
}

export interface ImposedPages {
  pages: readonly PdfPage[];
  plan: ImpositionRun;
  /** The layout the plan settled on. */
  layout: ImpositionPlan;
}

/**
 * Tiles label rasters onto larger sheets. Every sheet keeps the same size; the
 * last sheet may stay partly empty. An unplaceable label (larger than the
 * sheet) falls back to one page per label so the export never loses data.
 */
export function imposeLabelPages(
  labels: readonly PdfPage[],
  request: ImpositionRequest,
): ImposedPages {
  const first = labels[0];
  if (!first) {
    return { pages: [], plan: planImpositionRun(request, 0), layout: planImpositionRun(request, 0) };
  }
  const dotsPerMm = first.width / first.widthMm;
  const plan = planImpositionRun(
    { ...request, labelWidthMm: first.widthMm, labelHeightMm: first.heightMm },
    labels.length,
  );
  const layout = plan;
  if (!plan.feasible || plan.perSheet === 0) {
    return { pages: labels, plan, layout };
  }
  const sheetWidth = Math.max(1, Math.round(request.sheetWidthMm * dotsPerMm));
  const sheetHeight = Math.max(1, Math.round(request.sheetHeightMm * dotsPerMm));
  const pages: PdfPage[] = [];
  for (let start = 0; start < labels.length; start += plan.perSheet) {
    const mono = new Uint8Array(Math.ceil(sheetWidth / 8) * sheetHeight);
    const chunk = labels.slice(start, start + plan.perSheet);
    chunk.forEach((label, index) => {
      const slot = plan.placements[index];
      if (!slot) return;
      blitLabel(
        mono,
        sheetWidth,
        sheetHeight,
        label,
        Math.round(slot.xMm * dotsPerMm),
        Math.round(slot.yMm * dotsPerMm),
        slot.rotation,
      );
    });
    pages.push({
      widthMm: request.sheetWidthMm,
      heightMm: request.sheetHeightMm,
      width: sheetWidth,
      height: sheetHeight,
      mono,
    });
  }
  return { pages, plan, layout };
}