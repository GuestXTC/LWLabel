import { runScript } from '@lwlabel/core/lib/scriptEngine';
import { applyTransforms } from '@lwlabel/core/lib/transforms';
import { scriptedRowCells } from '@lwlabel/core/lib/variableBinding';
import { useLabelStore, selectBatchInputs } from '../store/labelStore';
import { printCopiesOf } from './printCopies';
import { serialFieldsForSend } from './sendZpl';
import { plannedSerialCounters } from './serialPrint';
import { recordPrintJob, type PrintHistoryEntry } from './reprintHistory';

/** Called only after a send actually succeeded. Persists serial resume state
 *  into the template and appends the job to the recent-reprint history. */
export function notePrintSuccess(input: {
  payload: string;
  printer: string;
  channel?: PrintHistoryEntry['channel'];
  host?: string;
  port?: number;
  title?: string;
}): void {
  const state = useLabelStore.getState();
  const fields = serialFieldsForSend(state);
  if (fields.length > 0) {
    const batch = selectBatchInputs(state);
    const count = batch?.dataset.rows.length ?? 1;
    const updates = plannedSerialCounters(fields, {
      count,
      copies: printCopiesOf(state.label),
      counters: state.label.serialCounters,
    });
    if (Object.keys(updates).length > 0) state.commitSerialCounters(updates);
  }
  runPostPrintHook(state, input);
  if (input.payload && input.channel !== 'browser' && input.channel !== 'server') {
    recordPrintJob({
      title: input.title ?? `${state.label.widthMm}×${state.label.heightMm} mm`,
      printer: input.printer,
      kind: 'zpl',
      payload: input.payload,
      ...(input.channel ? { channel: input.channel } : {}),
      ...(input.host ? { host: input.host } : {}),
      ...(input.port !== undefined ? { port: input.port } : {}),
    });
  }
}

/** Observational hook after a successful send. Never throws: an error here
 *  must not undo the print-success bookkeeping above. */
function runPostPrintHook(
  state: ReturnType<typeof useLabelStore.getState>,
  input: { printer: string; channel?: PrintHistoryEntry['channel']; title?: string },
): void {
  const source = (state.label.scripts?.onPostPrint ?? '').trim();
  if (!source) return;
  try {
    const headers = state.dataset?.headers ?? state.variables.map((v) => v.name);
    const rows = state.dataset?.rows.length
      ? state.dataset.rows
      : [state.variables.map((v) => v.defaultValue ?? '')];
    const copies = printCopiesOf(state.label);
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