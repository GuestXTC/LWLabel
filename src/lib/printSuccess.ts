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