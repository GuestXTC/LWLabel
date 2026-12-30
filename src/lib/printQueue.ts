import { sendRawLocal, sendZplLocal, type LocalPrintResult, type PrintOrigin } from './localPrint';
import { reorderQueued, type ReorderDirection } from '@lwlabel/core/lib/printJobPlanning';
import type { PrintHistoryBitmap, PrintHistoryFormat } from './reprintHistory';

/**
 * Client-side print queue.
 *
 * Every queued job carries its own payload, so later edits to the design can
 * never change what an earlier click prints. The runner is strictly serial —
 * one physical printer takes one stream at a time. A failed job parks itself as
 * `failed`; when `pauseOnFailure` is enabled (the app default) the queue pauses
 * and keeps the remaining jobs queued until the operator calls resume(), so a
 * misprint can be inspected before the rest of the batch goes out.
 */
export type PrintJobStatus = 'queued' | 'sending' | 'done' | 'failed';
export type PrintJobKind = 'zpl' | 'raw';

export interface PrintJob {
  id: string;
  title: string;
  printer: string;
  kind: PrintJobKind;
  /** ZPL text for `zpl`, bytes for `raw`. Snapshotted at enqueue time. */
  payload: string | Uint8Array;
  status: PrintJobStatus;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  attempts: number;
  error?: string;
  /** Design identity + copy count, snapshotted with the payload for the audit log. */
  source?: PrintOrigin;
  /** Wire format of a raw job (TSPL bitmap, ESC/POS, ...). */
  format?: PrintHistoryFormat;
  /** Grid metadata for a GDI bitmap job. */
  bitmap?: PrintHistoryBitmap;
  /** Reprint metadata, carried into the local history/audit trail. */
  reprintOf?: string;
  reprintReason?: string;
}

export interface PrintJobInput {
  title: string;
  printer: string;
  kind: PrintJobKind;
  payload: string | Uint8Array;
  source?: PrintOrigin;
  format?: PrintHistoryFormat;
  bitmap?: PrintHistoryBitmap;
  reprintOf?: string;
  reprintReason?: string;
}

export type PrintRunner = (job: PrintJob) => Promise<LocalPrintResult>;

export const defaultPrintRunner: PrintRunner = async (job) => {
  if (job.kind === 'raw') return sendRawLocal(job.printer, job.payload as Uint8Array, job.source);
  // The stored ZPL stays readable hex for export/history; only the wire copy
  // is compressed when the design's printer profile asks for :Z64: bitmaps.
  const { applyBitmapCompression } = await import('@lwlabel/core/lib/bitmapCompression');
  const { useLabelStore } = await import('../store/labelStore');
  const setting = useLabelStore.getState().printerProfile.bitmapCompression;
  return sendZplLocal(job.printer, applyBitmapCompression(job.payload as string, setting), job.source);
};

export interface PrintQueueOptions {
  /** Stop draining queued jobs after a failure until the operator resumes. */
  pauseOnFailure?: boolean;
  /** Invoked after a queued job is confirmed sent (not after enqueue). */
  onJobSent?: (job: PrintJob) => void;
}

export class PrintQueue {
  private readonly run: PrintRunner;
  private readonly pauseOnFailure: boolean;
  private readonly onJobSent?: (job: PrintJob) => void;
  private jobs: readonly PrintJob[] = [];
  private listeners = new Set<() => void>();
  private sequence = 0;
  private running = false;
  private paused = false;

  constructor(run: PrintRunner = defaultPrintRunner, options: PrintQueueOptions = {}) {
    this.run = run;
    this.pauseOnFailure = options.pauseOnFailure ?? false;
    this.onJobSent = options.onJobSent;
  }

  /** `useSyncExternalStore` contract: same reference between changes. */
  getSnapshot = (): readonly PrintJob[] => this.jobs;

  /** Whether draining is paused (after a failure or via {@link pause}). */
  getPaused = (): boolean => this.paused;

  pause = (): void => {
    if (this.paused) return;
    this.paused = true;
    this.emit();
  };

  /** Resumes a paused queue and continues with the next queued job. */
  resume = (): void => {
    if (!this.paused) return;
    this.paused = false;
    this.emit();
    void this.drain();
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Queues a job and starts draining; returns the job id. */
  enqueue = (input: PrintJobInput): string => {
    const id = `q${++this.sequence}`;
    const job: PrintJob = {
      id,
      title: input.title,
      printer: input.printer,
      kind: input.kind,
      payload: input.payload,
      status: 'queued',
      createdAt: Date.now(),
      attempts: 0,
      ...(input.source ? { source: input.source } : {}),
      ...(input.format ? { format: input.format } : {}),
      ...(input.bitmap ? { bitmap: input.bitmap } : {}),
      ...(input.reprintOf ? { reprintOf: input.reprintOf } : {}),
      ...(input.reprintReason ? { reprintReason: input.reprintReason } : {}),
    };
    this.jobs = [...this.jobs, job];
    this.emit();
    void this.drain();
    return id;
  };

  /** Drops a job that has not started yet; a sending job can't be recalled. */
  cancel = (id: string): void => {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || job.status !== 'queued') return;
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.emit();
  };

  /** Re-queues a failed job at the back of the line. */
  retry = (id: string): void => {
    const job = this.jobs.find((j) => j.id === id);
    if (!job || job.status !== 'failed') return;
    this.jobs = this.jobs.map((j) =>
      j.id === id ? { ...j, status: 'queued', error: undefined, finishedAt: undefined } : j,
    );
    this.emit();
    void this.drain();
  };

  /** Removes finished jobs, keeping anything still pending or failed. */
  clearFinished = (): void => {
    const next = this.jobs.filter((j) => j.status === 'queued' || j.status === 'sending' || j.status === 'failed');
    if (next.length === this.jobs.length) return;
    this.jobs = next;
    this.emit();
  };

  /** Reorders a still-queued job; a sending/done/failed job cannot be moved. */
  reorder = (id: string, direction: ReorderDirection): void => {
    const next = reorderQueued(this.jobs, id, direction);
    if (next === this.jobs) return;
    this.jobs = next;
    this.emit();
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private patch(id: string, changes: Partial<PrintJob>): void {
    this.jobs = this.jobs.map((j) => (j.id === id ? { ...j, ...changes } : j));
    this.emit();
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        if (this.paused) break;
        const next = this.jobs.find((j) => j.status === 'queued');
        if (!next) break;
        this.patch(next.id, { status: 'sending', startedAt: Date.now(), attempts: next.attempts + 1 });
        let result: LocalPrintResult;
        try {
          result = await this.run(next);
        } catch (e) {
          result = { kind: 'error', message: e instanceof Error ? e.message : String(e) };
        }
        if (result.kind === 'sent') {
          this.patch(next.id, { status: 'done', finishedAt: Date.now() });
          try {
            this.onJobSent?.(next);
          } catch {
            /* history hook must never stall the queue */
          }
        } else {
          this.patch(next.id, { status: 'failed', finishedAt: Date.now(), error: result.message });
          if (this.pauseOnFailure) {
            this.paused = true;
            this.emit();
            break;
          }
        }
      }
    } finally {
      this.running = false;
    }
    // A resume() that raced with the tail of drain() may find running === true;
    // re-enter once the flag clears so queued work never strands.
    if (!this.paused && this.jobs.some((j) => j.status === 'queued')) void this.drain();
  }
}

/** The app's one queue; tests construct their own with a fake runner. */
export const printQueue = new PrintQueue(defaultPrintRunner, {
  pauseOnFailure: true,
  onJobSent: (job) => {
    if (job.kind === 'zpl' && typeof job.payload === 'string') {
      // Lazy require avoids a module cycle: printSuccess reads store and serial helpers.
      void import('./printSuccess').then(({ notePrintSuccess }) =>
        notePrintSuccess({
          payload: job.payload as string,
          printer: job.printer,
          channel: 'local',
          title: job.title,
          ...(job.source ? { origin: job.source } : {}),
          ...(job.source?.copies !== undefined ? { copies: job.source.copies } : {}),
          ...(job.source?.documentId ? { documentId: job.source.documentId } : {}),
          ...(job.reprintOf ? { reprintOf: job.reprintOf, skipLastPrintQuantity: true, skipBookkeeping: true } : {}),
          ...(job.reprintReason ? { reprintReason: job.reprintReason } : {}),
        }),
      );
      return;
    }
    if (job.kind === 'raw' && job.payload instanceof Uint8Array) {
      void import('./printSuccess').then(({ noteRawPrintSuccess }) => noteRawPrintSuccess(job));
    }
  },
});
