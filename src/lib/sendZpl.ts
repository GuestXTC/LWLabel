import { generateBatchZpl, generateMultiPageZPL } from "@lwlabel/core/lib/zplGenerator";
import { zplForExport } from "@lwlabel/core/lib/zplLabelMeta";
import { recallOnlyPath } from "@lwlabel/core/lib/storedFormat";
import { printCopiesOf, withPrintCopies } from "./printCopies";
import {
  currentObjects,
  currentPageLabel,
  printDocumentOf,
  selectBatchInputs,
  selectKeepExportMetadata,
  type LabelState,
} from "../store/labelStore";

/** The bytes a label send carries: batch form while a dataset is mapped, the document emit otherwise.
 *  The send and the notices above its button read this one derivation, so they cannot name different jobs.
 *  `sampleRows` caps the recall blocks for a caller that reads the commands and not the data. */
export function sendZpl(s: LabelState, sampleRows?: number): string {
  const batch = selectBatchInputs(s);
  // 打印时输入的值随文档一起生效：它们只在默认值未变时有效。
  const { variables, pages } = printDocumentOf(s);
  if (!batch) return zplForExport(generateMultiPageZPL(s.label, pages, variables), selectKeepExportMetadata(s));
  const dataset =
    sampleRows === undefined ? batch.dataset : { ...batch.dataset, rows: batch.dataset.rows.slice(0, sampleRows) };
  return zplForExport(
    generateBatchZpl(currentPageLabel(s), currentObjects(s), variables, dataset, batch.mapping),
    selectKeepExportMetadata(s),
  );
}

/** Whether the quantity field may edit the design's ^PQ for this send. A recalled format prints what the printer
 *  holds, and the edit regenerates a page that replays its imported bytes. */
export function designQuantitySteersSend(s: LabelState): boolean {
  if (s.pages.some((p) => p.overlay !== undefined)) return false;
  const printed = selectBatchInputs(s) ? [currentPageLabel(s)] : s.pages;
  return printed.every((p) => recallOnlyPath(p) === undefined);
}

/** What a printer transport sends. Generated labels already carry the config's ^PQ; replayed or recalled
 *  frames are overridden at send time so the single quantity field works for those designs too. */
export function sendPrintZpl(s: LabelState, sampleRows?: number): string {
  const zpl = sendZpl(s, sampleRows);
  if (designQuantitySteersSend(s)) return zpl;
  return withPrintCopies(zpl, printCopiesOf(s.label));
}
