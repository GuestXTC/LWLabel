import { applyTransforms } from "@lwlabel/core/lib/transforms";
import { scriptedRowCells } from "@lwlabel/core/lib/variableBinding";
import { activeDocument } from "./documentTabs";
import { useLabelStore, selectBatchInputs } from "../store/labelStore";
import { printCopiesOf } from "./printCopies";
import type { PrintBookkeepingSnapshot, PrintOrigin } from "./localPrint";
import { serialFieldsForSend } from "./sendZpl";
import { plannedSerialStrings, plannedSerialUpdates } from "./serialPrint";

/** Capture the serial counters, post-print hook rows and serial writeback
 *  payload of the currently open document at click/queue time. */
export function buildPrintBookkeepingSnapshot(
  state: ReturnType<typeof useLabelStore.getState> = useLabelStore.getState(),
  labelTitle?: string,
): PrintBookkeepingSnapshot {
  const label = state.label;
  const copies = printCopiesOf(label);
  const fields = serialFieldsForSend(state);
  const batch = selectBatchInputs(state);
  const count = batch?.dataset.rows.length ?? 1;
  const now = new Date();
  const updateOptions = {
    count,
    copies,
    counters: label.serialCounters,
    resetStates: label.serialResetState,
    startSerial: state.runtimeStartSerial,
    autoResume: label.serialAutoContinue === true,
    now,
  };
  const updates = fields.length > 0 ? plannedSerialUpdates(fields, updateOptions) : { counters: {}, resetStates: {} };
  const snapshot: PrintBookkeepingSnapshot = {
    labelTitle: labelTitle?.trim() || activeDocument()?.name || `${label.widthMm}×${label.heightMm} mm`,
  };
  if (Object.keys(updates.counters).length > 0) snapshot.serialCounters = updates.counters;
  if (Object.keys(updates.resetStates).length > 0) snapshot.serialResetStates = updates.resetStates;

  const hookSource = (label.scripts?.onPostPrint ?? "").trim();
  if (hookSource) {
    const headers = state.dataset?.headers ?? state.variables.map((v) => v.name);
    const rows = state.dataset?.rows.length
      ? state.dataset.rows
      : [state.variables.map((v) => v.defaultValue ?? "")];
    const events = rows.map((row, index) => {
      const cells = scriptedRowCells(headers, row, label.scripts, index);
      const record: Record<string, string> = {};
      headers.forEach((h, i) => { record[h] = cells[i] ?? ""; });
      const variables: Record<string, string> = {};
      for (const v of state.variables) {
        const header = state.columnMapping?.bindings?.[v.id];
        const col = header === undefined ? -1 : headers.indexOf(header);
        const raw = col >= 0 ? (cells[col] ?? "") : (v.defaultValue ?? "");
        variables[v.name] = v.transforms?.length ? applyTransforms(raw, v.transforms) : raw;
      }
      return { record, variables, index };
    });
    snapshot.postPrint = { source: hookSource, events };
  }

  const wb = label.serialWriteback;
  if (wb?.enabled) {
    const stringsByField = fields.length > 0 ? plannedSerialStrings(fields, updateOptions) : {};
    const groups = Object.entries(stringsByField).map(([fieldId, serials]) => ({
      fieldId,
      seed: fields.find((f) => f.id === fieldId)?.seed ?? "",
      serials,
    }));
    snapshot.serialWriteback = {
      cfg: {
        enabled: true,
        ...(wb.url ? { url: wb.url } : {}),
        ...(wb.token ? { token: wb.token } : {}),
        ...(wb.downloadCsv !== undefined ? { downloadCsv: wb.downloadCsv } : {}),
      },
      groups,
    };
  }
  return snapshot;
}

/** Snapshot of "what is being printed" at the click, so the print log can name
 *  the design even after the tab is renamed or closed. */
export function currentPrintOrigin(): PrintOrigin {
  const state = useLabelStore.getState();
  const tab = activeDocument();
  const copies = printCopiesOf(state.label);
  return {
    ...(tab?.id ? { documentId: tab.id } : {}),
    ...(tab?.name ? { fileName: tab.name } : {}),
    ...(tab?.path ? { filePath: tab.path } : {}),
    copies,
    bookkeeping: buildPrintBookkeepingSnapshot(state, tab?.name),
  };
}
