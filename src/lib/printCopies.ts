import type { LabelConfig } from '@lwlabel/core/types/LabelConfig';

/** Print quantity is one value shared by every printer, not a per-printer setting. */
export const MAX_PRINT_COPIES = 99_999_999;

/** The copies a label asks for. Empty/zero/negative values fall back to one. */
export function printCopiesOf(label: { printQuantity?: number } | null | undefined): number {
  const raw = Number(label?.printQuantity ?? 1);
  if (!Number.isFinite(raw) || raw <= 1) return 1;
  return Math.min(MAX_PRINT_COPIES, Math.round(raw));
}

/** A saved label reopens with the count of its last successful print; labels
 *  saved before that record existed keep their configured quantity. */
export function withLastPrintedQuantity(label: LabelConfig): LabelConfig {
  if (label.lastPrintQuantity === undefined) return label;
  const copies = printCopiesOf({ printQuantity: label.lastPrintQuantity });
  return { ...label, printQuantity: copies > 1 ? copies : undefined };
}

/** ZPL that replays imported bytes or recalls a stored format does not regenerate ^PQ from the label config,
 *  so override every format frame's print quantity at send time. Extra ^PQ parameters (pause, replicates,
 *  override, RFID void) are kept when the frame already carries a ^PQ. */
export function withPrintCopies(zpl: string, copies: number): string {
  if (!zpl) return zpl;
  const n = printCopiesOf({ printQuantity: copies });
  return zpl.replace(/\^XA[\s\S]*?\^XZ/gi, (frame) => {
    if (/\^PQ\d*/i.test(frame)) return frame.replace(/\^PQ\d*/gi, `^PQ${n}`);
    return frame.replace(/\^XZ$/i, `^PQ${n}^XZ`);
  });
}