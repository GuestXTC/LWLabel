import type { LabelConfig } from '@lwlabel/core/types/LabelConfig';
import { MAX_PRINT_QUANTITY, normalizePrintQuantity } from '@lwlabel/core/lib/printQuantity';

/** Print quantity is one value shared by every printer, not a per-printer setting. */
export const MAX_PRINT_COPIES = MAX_PRINT_QUANTITY;

/** The copies a label asks for. Empty/zero/negative values fall back to one. */
export function printCopiesOf(label: { printQuantity?: number } | null | undefined): number {
  return normalizePrintQuantity(label?.printQuantity);
}

/** Opening a saved label from disk restores the last successfully printed count;
 *  a label without that record defaults to 1. Session-only edits inside an open
 *  tab are preserved by documentTabs passing restoreLastPrintQuantity=false. */
export function withLastPrintedQuantity(label: LabelConfig): LabelConfig {
  const copies = label.lastPrintQuantity === undefined
    ? 1
    : printCopiesOf({ printQuantity: label.lastPrintQuantity });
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