import { effectiveDpmm, type PageLabel } from "@lwlabel/core/types/LabelConfig";
import { sheetLayoutDots } from "@lwlabel/core/lib/labelsAcross";
import { dotsToPx, mmToDots } from "@lwlabel/core/lib/coordinates";
import type { RulerGuides } from "../../lib/rulerGuides";

/** Node name of a gap between two labels. */
export const ACROSS_GAP = "across-gap";

export interface AcrossRectPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AcrossLayoutPx {
  labels: readonly AcrossRectPx[];
}

/** Every label cell of the sheet as x, y, width and height in px from the sheet edge. Null for a single label. */
export function acrossLayoutPx(label: PageLabel, scale: number): AcrossLayoutPx | null {
  const sheet = sheetLayoutDots(label);
  if (!sheet) return null;
  const dpmm = effectiveDpmm(label);
  const px = (rect: { x: number; y: number; width: number; height: number }): AcrossRectPx => ({
    x: dotsToPx(rect.x, scale, dpmm),
    y: dotsToPx(rect.y, scale, dpmm),
    width: dotsToPx(rect.width, scale, dpmm),
    height: dotsToPx(rect.height, scale, dpmm),
  });
  return { labels: sheet.cellsDots.map(px) };
}

/** The guides plus the edges and centre of every label cell, in label mm. The sheet's own
 *  edges and centre stay out, the label rect snaps to those. Like a guide, each sits on a whole dot. */
export function withAcrossGuides(guides: RulerGuides, label: PageLabel): RulerGuides {
  const sheet = sheetLayoutDots(label);
  if (!sheet) return guides;
  const dpmm = effectiveDpmm(label);
  const shift = label.labelShift ?? 0;
  const anchors = (start: number, size: number) => [start, Math.round(start + size / 2), start + size];
  const linerX = new Set(anchors(0, mmToDots(label.widthMm, dpmm)));
  const linerY = new Set(anchors(0, mmToDots(label.heightMm, dpmm)));
  const cells = sheet.cellsDots;
  const colsX = new Set(
    cells.flatMap((c) => anchors(c.x, c.width)).filter((dots) => !linerX.has(dots)),
  );
  const rowsY = new Set(
    cells.flatMap((c) => anchors(c.y, c.height)).filter((dots) => !linerY.has(dots)),
  );
  return {
    x: [...guides.x, ...[...colsX].map((dots) => (shift + dots) / dpmm)],
    y: [...guides.y, ...[...rowsY].map((dots) => dots / dpmm)],
  };
}