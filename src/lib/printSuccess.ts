import { runScript } from '@lwlabel/core/lib/scriptEngine';
import { useLabelStore } from '../store/labelStore';
import { printCopiesOf } from './printCopies';
import { recordPrintJob, type PrintHistoryBitmap, type PrintHistoryEntry, type PrintHistoryFormat } from './reprintHistory';
import { bytesToBase64 } from './localBitmap';
import { activeDocument, recordLastPrintQuantity, recordSerialBookkeeping } from './documentTabs';
import type { PostPrintSnapshot, PrintOrigin } from './localPrint';
import { buildPrintBookkeepingSnapshot } from './printOrigin';
import { runSerialWritebackAfterPrint } from './serialWritebackRunner';

/** Shared success bookkeeping for every channel: serial resume state, post-print
 *  hook, serial writeback and last-printed quantity, always applied against the
 *  originating document tab (even if another tab is active by then). */
function applyPrintBookkeeping(params: {
  state: ReturnType<typeof useLabelStore.getState>;
  origin?: PrintOrigin;
  documentId?: string;
  copies: number;
  printer?: string;
  title?: string;
  skipLastPrintQuantity?: boolean;
  skipBookkeeping?: boolean;
}): void {
  const { state, origin } = params;
  const documentId = origin?.documentId ?? params.documentId;
  if (params.skipBookkeeping) return;
  let snapshot = origin?.bookkeeping;
  if (!snapshot) {
    // Legacy callers without a queue-time snapshot can only safely update the active document.
    if (!documentId || documentId === activeDocument()?.id) snapshot = buildPrintBookkeepingSnapshot(state);
  }
  if (snapshot) {
    recordSerialBookkeeping(snapshot.serialCounters, snapshot.serialResetStates, documentId, origin?.filePath);
    if (snapshot.postPrint) {
      runPostPrintSnapshot(snapshot.postPrint, params.printer, params.title, snapshot.labelTitle, params.copies);
    }
    if (snapshot.serialWriteback) {
      void runSerialWritebackAfterPrint({
        printer: params.printer ?? '',
        title: params.title,
        count: 1,
        copies: params.copies,
        documentId,
        snapshot: snapshot.serialWriteback,
      });
    }
  }
  if (!params.skipLastPrintQuantity) recordLastPrintQuantity(params.copies, documentId, origin?.filePath);
}

/** Called after a non-queued channel (system print / browser print) succeeded.
 *  Records the same bookkeeping as queued jobs without adding a ZPL history entry. */
export function recordPrintBookkeeping(origin?: PrintOrigin, extra?: { printer?: string; title?: string }): void {
  const state = useLabelStore.getState();
  const copies = origin?.copies === undefined
    ? printCopiesOf(state.label)
    : printCopiesOf({ printQuantity: origin.copies });
  applyPrintBookkeeping({
    state,
    origin,
    documentId: origin?.documentId,
    copies,
    printer: extra?.printer,
    title: extra?.title,
  });
}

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
  /** Origin snapshot captured at click/queue time (preferred over documentId alone). */
  origin?: PrintOrigin;
  /** Reprints replay old bytes and must not rewrite the label's quantity. */
  skipLastPrintQuantity?: boolean;
  /** Reprints / replayed payloads must not advance serials or fire post-print hooks. */
  skipBookkeeping?: boolean;
}): void {
  const state = useLabelStore.getState();
  const origin = input.origin;
  const documentId = origin?.documentId ?? input.documentId;
  const rawCopies = input.copies ?? origin?.copies;
  const copies = rawCopies === undefined ? printCopiesOf(state.label) : printCopiesOf({ printQuantity: rawCopies });
  const skipBookkeeping = input.skipBookkeeping === true || input.reprintOf !== undefined;
  applyPrintBookkeeping({
    state,
    ...(origin ? { origin } : {}),
    documentId,
    copies,
    printer: input.printer,
    title: input.title,
    skipLastPrintQuantity: input.skipLastPrintQuantity,
    skipBookkeeping,
  });
  // Server jobs are kept locally too so the reprint dialog can replay them
  // through the same server channel; the server keeps its own job log as well.
  if (input.payload && input.channel !== 'browser') {
    recordPrintJob({
      title: input.title ?? origin?.bookkeeping?.labelTitle ?? `${state.label.widthMm}×${state.label.heightMm} mm`,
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

/** Local history hook for a raw job (TSPL bitmap, ESC/POS, GDI bitmap, ...) that
 *  the print queue / channel confirmed sent. The exact bytes are kept so the job
 *  can be reprinted, and the originating label gets full print bookkeeping. */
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
  const state = useLabelStore.getState();
  if (!job.reprintOf) {
    const copies = job.source?.copies === undefined
      ? printCopiesOf(state.label)
      : printCopiesOf({ printQuantity: job.source.copies });
    applyPrintBookkeeping({
      state,
      ...(job.source ? { origin: job.source } : {}),
      documentId: job.source?.documentId,
      copies,
      printer: job.printer,
      title: job.title,
    });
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

/** Runs the captured onPostPrint events. Never throws: a hook error must not undo
 *  the print-success bookkeeping above. */
function runPostPrintSnapshot(
  snapshot: PostPrintSnapshot,
  printer: string | undefined,
  title: string | undefined,
  fallbackTitle: string | undefined,
  copies: number,
): void {
  try {
    const now = new Date().toISOString();
    const template = title ?? fallbackTitle ?? '';
    for (const event of snapshot.events) {
      try {
        const result = runScript(snapshot.source, {
          record: event.record,
          variables: event.variables,
          index: event.index,
          copies,
          printer: printer ?? '',
          template,
          now,
        }, { event: 'onPostPrint', handler: 'onPostPrint' });
        if (!result.ok) {
          console.warn(`[onPostPrint] row ${event.index + 1}: ${result.error?.message ?? 'script failed'}`);
          break;
        }
      } catch (err) {
        console.warn('[onPostPrint] hook failed:', err);
        break;
      }
    }
  } catch (err) {
    console.warn('[onPostPrint] hook failed:', err);
  }
}
