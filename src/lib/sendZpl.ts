import { generateBatchZpl, generateMultiPageZPL } from "@lwlabel/core/lib/zplGenerator";
import { pagePrintsFor, pagesForRow } from "@lwlabel/core/lib/pageConditions";
import { pageLabelConfig, type Page } from "@lwlabel/core/types/Group";
import { scriptedRows } from "@lwlabel/core/lib/variableBinding";
import type { ActiveRow } from "@lwlabel/core/lib/variableBinding";
import { printVariables } from "@lwlabel/core/lib/printValues";
import { applyFormAnswers } from "@lwlabel/core/lib/printForm";
import { zplForExport } from "@lwlabel/core/lib/zplLabelMeta";
import { recallOnlyPath } from "@lwlabel/core/lib/storedFormat";
import { printCopiesOf, withPrintCopies } from "./printCopies";
import {
  expandSerialScheduleZpl,
  hasSerialSchedule,
  serialFieldsOfObjects,
} from "./serialPrint";
import {
  currentObjects,
  currentPageLabel,
  printDocumentOf,
  selectBatchInputs,
  selectKeepExportMetadata,
  type LabelState,
} from "../store/labelStore";

/** Serial fields that participate in the current send (current page in batch
 *  mode, all pages otherwise). */
export function serialFieldsForSend(s: LabelState): ReturnType<typeof serialFieldsOfObjects> {
  const batch = selectBatchInputs(s);
  if (batch) return serialFieldsOfObjects(currentObjects(s));
  const { variables } = printDocumentOf(s);
  const objects = s.pages
    .filter((page) => pagePrintsFor(page, variables))
    .flatMap((page) => page.objects);
  return serialFieldsOfObjects(objects);
}

/** Whether any page is a conditional template page. */
const hasConditionalPages = (pages: readonly Page[]): boolean => pages.some((page) => page.printCondition !== undefined);

/** Software serial scheduling applies to single-page jobs, single-label
 *  multi-page documents (each copy keeps every page in order) and batch jobs on
 *  a non-conditional template. A conditional multi-page batch switches page
 *  sets per record, so firmware owns its serials there. */
export function serialSoftwareExpansionActive(s: LabelState): boolean {
  if (!hasSerialSchedule(serialFieldsForSend(s), s.runtimeStartSerial)) return false;
  const batch = selectBatchInputs(s);
  return !(batch !== null && s.pages.length > 1 && hasConditionalPages(s.pages));
}

function applySerialJob(s: LabelState, raw: string, sampleRows?: number): { zpl: string; expanded: boolean } {
  const fields = serialFieldsForSend(s);
  const batch = selectBatchInputs(s);
  if (!serialSoftwareExpansionActive(s)) {
    return { zpl: raw, expanded: false };
  }
  const totalRows = batch?.dataset.rows.length ?? 1;
  const count = sampleRows === undefined ? totalRows : Math.min(totalRows, sampleRows);
  const result = expandSerialScheduleZpl(raw, fields, {
    count,
    copies: printCopiesOf(s.label),
    counters: s.label.serialCounters,
    resetStates: s.label.serialResetState,
    startSerial: s.runtimeStartSerial,
    autoResume: s.label.serialAutoContinue === true,
    now: new Date(),
    multiPage: batch === null && s.pages.length > 1,
  });
  return { zpl: result.zpl, expanded: result.expanded };
}

/** The bytes a label send carries: batch form while a dataset is mapped, the document emit otherwise.
 *  The send and the notices above its button read this one derivation, so they cannot name different jobs.
 *  `sampleRows` caps the recall blocks for a caller that reads the commands and not the data. */
export function sendZpl(s: LabelState, sampleRows?: number): string {
  const rawBatch = selectBatchInputs(s);
  const batch = rawBatch && s.label.scripts
    ? { ...rawBatch, dataset: scriptedRows(rawBatch.dataset, s.label.scripts) }
    : rawBatch;
  // 打印时输入的值随文档一起生效：它们只在默认值未变时有效。
  const { variables, pages } = printDocumentOf(s);
  let raw: string;
  const perRowAnswers =
    batch && s.printForm && s.runtimeRowAnswers && s.runtimeRowAnswers.length > 1
      ? s.runtimeRowAnswers
      : null;
  const copies = printCopiesOf(s.label);
  const serialScheduled = serialSoftwareExpansionActive(s);
  const liveClock = s.label.clockRefreshPerLabel === true && !serialScheduled;
  if (batch && perRowAnswers && s.printForm) {
    // Per-record form trigger: each batch row is generated with its own answers.
    const data = sampleRows === undefined ? batch.dataset : { ...batch.dataset, rows: batch.dataset.rows.slice(0, sampleRows) };
    const label = currentPageLabel(s);
    const objects = currentObjects(s);
    const frames: string[] = [];
    for (let index = 0; index < data.rows.length; index++) {
      const row = data.rows[index];
      if (!row) continue;
      const answers = perRowAnswers[Math.min(index, perRowAnswers.length - 1)] ?? s.runtimeAnswers ?? {};
      const rowVariables = printVariables(
        applyFormAnswers(s.variables, s.printForm, answers),
        s.pages,
        s.typedValues,
        s.dataset,
        s.columnMapping,
      );
      const rowData = { ...data, rows: [row] };
      if (hasConditionalPages(s.pages) && s.pages.length > 1) {
        const active: ActiveRow = { headers: data.headers, records: [row], mapping: batch.mapping };
        for (const { page } of pagesForRow(s.pages, rowVariables, active)) {
          frames.push(generateBatchZpl(pageLabelConfig(s.label, page), page.objects, rowVariables, rowData, batch.mapping, rowVariables));
        }
      } else if (liveClock && !serialScheduled) {
        for (let copy = 0; copy < Math.max(1, copies); copy++) {
          frames.push(generateBatchZpl(label, objects, rowVariables, rowData, batch.mapping, rowVariables, new Date()));
        }
      } else {
        frames.push(generateBatchZpl(label, objects, rowVariables, rowData, batch.mapping));
      }
    }
    raw = frames.join('\n');
  } else if (!batch) {
    raw = liveClock && copies > 1 && !serialScheduled
      // 逐张刷新：每份标签单独求值一次时钟标记（不能用同一时刻拼成一份）。
      ? Array.from({ length: copies }, () => generateMultiPageZPL(s.label, pages, variables)).join('\n')
      : generateMultiPageZPL(s.label, pages, variables);
  } else if (liveClock && !serialScheduled) {
    const data = sampleRows === undefined ? batch.dataset : { ...batch.dataset, rows: batch.dataset.rows.slice(0, sampleRows) };
    const label = currentPageLabel(s);
    const objects = currentObjects(s);
    const frames: string[] = [];
    for (const row of data.rows) {
      for (let copy = 0; copy < Math.max(1, copies); copy++) {
        frames.push(
          generateBatchZpl(
            label,
            objects,
            variables,
            { ...data, rows: [row] },
            batch.mapping,
            variables,
            new Date(),
          ),
        );
      }
    }
    raw = frames.join('\n');
  } else if (hasConditionalPages(s.pages) && s.pages.length > 1) {
    // Conditional template pages: each record prints the pages whose condition holds for it.
    const data = sampleRows === undefined ? batch.dataset : { ...batch.dataset, rows: batch.dataset.rows.slice(0, sampleRows) };
    const frames: string[] = [];
    for (const row of data.rows) {
      const active: ActiveRow = { headers: data.headers, records: [row], mapping: batch.mapping };
      for (const { page } of pagesForRow(s.pages, variables, active)) {
        frames.push(
          generateBatchZpl(
            pageLabelConfig(s.label, page),
            page.objects,
            variables,
            { ...data, rows: [row] },
            batch.mapping,
            variables,
          ),
        );
      }
    }
    raw = frames.join('\n');
  } else {
    const dataset =
      sampleRows === undefined ? batch.dataset : { ...batch.dataset, rows: batch.dataset.rows.slice(0, sampleRows) };
    raw = generateBatchZpl(currentPageLabel(s), currentObjects(s), variables, dataset, batch.mapping);
  }
  return zplForExport(applySerialJob(s, raw, sampleRows).zpl, selectKeepExportMetadata(s));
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
  // Software serial expansion already emitted one frame per physical label
  // (including copies); stamping ^PQ again would multiply the job.
  const serialActive = serialSoftwareExpansionActive(s);
  if (serialActive) return zpl;
  // 时钟逐张刷新模式已按份数展开成独立帧，不能再叠加 ^PQ。
  if (s.label.clockRefreshPerLabel && !serialSoftwareExpansionActive(s)) return zpl;
  if (designQuantitySteersSend(s)) return zpl;
  return withPrintCopies(zpl, printCopiesOf(s.label));
}
