import { runScript } from '@lwlabel/core/lib/scriptEngine';
import { applyTransforms } from '@lwlabel/core/lib/transforms';
import { scriptedRowCells } from '@lwlabel/core/lib/variableBinding';
import { useLabelStore, selectBatchInputs } from '../store/labelStore';
import { printCopiesOf } from './printCopies';
import { serialFieldsForSend } from './sendZpl';
import { plannedSerialUpdates } from './serialPrint';
import { recordPrintJob, type PrintHistoryBitmap, type PrintHistoryEntry, type PrintHistoryFormat } from './reprintHistory';
import { bytesToBase64 } from './localBitmap';
import { recordLastPrintQuantity } from './documentTabs';
import type { PrintOrigin } from './localPrint';
import { runSerialWritebackAfterPrint } from './serialWritebackRunner';

/** Called only after a send actually succeeded. Persists serial resume state
 *  into the template and appends the job to the recent-reprint history. */
export function notePrintSuccess(input: {
  payload: string;
  printer: string;
  channel?: PrintHistoryEntry['channel'];
  host?: string;
  port?: number;
  title?: string;
  reprintOf?: string;
  reprintReason?: string;
  /** Copies snapshotted when the job was queued; defaults to the open label. */
  copies?: number;
  /** Tab that queued the job, so delayed completion updates its own label. */
  documentId?: string;
  /** Reprints replay old bytes and must not rewrite the label's quantity. */
  skipLastPrintQuantity?: boolean;
}): void {
  const state = useLabelStore.getState();
  const copies = input.copies === undefined ? printCopiesOf(state.label) : printCopiesOf({ printQuantity: input.copies });
  const fields = serialFieldsForSend(state);
  if (fields.length > 0) {
    const batch = selectBatchInputs(state);
    const count = batch?.dataset.rows.length ?? 1;
    const updates = plannedSerialUpdates(fields, {
      count,
      copies,
      counters: state.label.serialCounters,
      resetStates: state.label.serialResetState,
      startSerial: state.runtimeStartSerial,
      autoResume: state.label.serialAutoContinue === true,
      now: new Date(),
    });
    if (Object.keys(updates.counters).length > 0) state.commitSerialCounters(updates.counters);
    if (Object.keys(updates.resetStates).length > 0) state.commitSerialResetStates(updates.resetStates);
  }
  runPostPrintHook(state, input, copies);
  if (!input.skipLastPrintQuantity) recordLastPrintQuantity(copies, input.documentId);
  if (state.label.serialWriteback?.enabled) {
    const batch = selectBatchInputs(state);
    const count = batch?.dataset.rows.length ?? 1;
    void runSerialWritebackAfterPrint({
      printer: input.printer,
      title: input.title,
      count,
      copies,
    });
  }
  // Server jobs are kept locally too so the reprint dialog can replay them
  // through the same server channel; the server keeps its own job log as well.
  if (input.payload && input.channel !== 'browser') {
    recordPrintJob({
      title: input.title ?? `${state.label.widthMm}×${state.label.heightMm} mm`,
      printer: input.printer,
      kind: 'zpl',
      payload: input.payload,
      ...(input.channel ? { channel: input.channel } : {}),
      ...(input.host ? { host: input.host } : {}),
      ...(input.port !== undefined ? { port: input.port } : {}),
      ...(input.reprintOf ? { reprintOf: input.reprintOf } : {}),
      ...(input.reprintReason ? { reprintReason: input.reprintReason } : {}),
    });
  }
}

/** Local history hook for a raw job (TSPL bitmap, ESC/POS, ...) that the print
 *  queue confirmed sent. The exact bytes are kept so the job can be reprinted. */
export function noteRawPrintSuccess(job: {
  title: string;
  printer: string;
  payload: string | Uint8Array;
  format?: PrintHistoryFormat;
  bitmap?: PrintHistoryBitmap;
  reprintOf?: string;
  reprintReason?: string;
  source?: PrintOrigin;
}): void {
  if (!job.reprintOf && job.source?.copies !== undefined) {
    recordLastPrintQuantity(job.source.copies, job.source.documentId);
  }
  if (!(job.payload instanceof Uint8Array)) return;
  const binaryBase64 = bytesToBase64(job.payload);
  recordPrintJob({
    title: job.title,
    printer: job.printer,
    kind: 'raw',
    payload: '',
    format: job.format ?? 'raw',
    binaryBase64,
    channel: 'local',
    ...(job.bitmap ? { bitmap: job.bitmap } : {}),
    ...(job.reprintOf ? { reprintOf: job.reprintOf } : {}),
    ...(job.reprintReason ? { reprintReason: job.reprintReason } : {}),
  });
}

/** Observational hook after a successful send. Never throws: an error here
 *  must not undo the print-success bookkeeping above. */
function runPostPrintHook(
  state: ReturnType<typeof useLabelStore.getState>,
  input: { printer: string; channel?: PrintHistoryEntry['channel']; title?: string },
  copies: number,
): void {
  const source = (state.label.scripts?.onPostPrint ?? '').trim();
  if (!source) return;
  try {
    const headers = state.dataset?.headers ?? state.variables.map((v) => v.name);
    const rows = state.dataset?.rows.length
      ? state.dataset.rows
      : [state.variables.map((v) => v.defaultValue ?? '')];
    const now = new Date().toISOString();
    const template = input.title ?? `${state.label.widthMm}×${state.label.heightMm} mm`;
    for (let index = 0; index < rows.length; index++) {
      const cells = scriptedRowCells(headers, rows[index] ?? [], state.label.scripts, index);
      const record: Record<string, string> = {};
      headers.forEach((h, i) => { record[h] = cells[i] ?? ''; });
      const variables: Record<string, string> = {};
      for (const v of state.variables) {
        const header = state.columnMapping?.bindings?.[v.id];
        const col = header === undefined ? -1 : headers.indexOf(header);
        const raw = col >= 0 ? (cells[col] ?? '') : (v.defaultValue ?? '');
        variables[v.name] = v.transforms?.length ? applyTransforms(raw, v.transforms) : raw;
      }
      const result = runScript(source, {
        record,
        variables,
        index,
        copies,
        printer: input.printer,
        template,
        now,
      }, { event: 'onPostPrint', handler: 'onPostPrint' });
      if (!result.ok) {
        console.warn(`[onPostPrint] row ${index + 1}: ${result.error?.message ?? 'script failed'}`);
        break;
      }
    }
  } catch (err) {
    console.warn('[onPostPrint] hook failed:', err);
  }
}