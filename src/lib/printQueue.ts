import { sendRawLocal, sendZplLocal, type LocalPrintResult, type PrintOrigin } from './localPrint';
import { reorderQueued, type ReorderDirection } from '@zplab/core/lib/printJobPlanning';

/**
 * Client-side print queue.
 *
 * Every queued job carries its own payload, so later edits to the design can
 * never change what an earlier click prints. The runner is strictly serial —
 * one physical printer takes one stream at a time — and a failure never blocks
 * the jobs behind it: it parks the job as `failed` and moves on, so a queue
 * with one dead job still drains.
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
}

export interface PrintJobInput {
  title: string;
  printer: string;
  kind: PrintJobKind;
  payload: string | Uint8Array;
  source?: PrintOrigin;
}

export type PrintRunner = (job: PrintJob) => Promise<LocalPrintResult>;

export const defaultPrintRunner: PrintRunner = (job) =>
  job.kind === 'raw'
    ? sendRawLocal(job.printer, job.payload as Uint8Array, job.source)
    : sendZplLocal(job.printer, job.payload as string, job.source);

export class PrintQueue {
  private readonly run: PrintRunner;
  private jobs: readonly PrintJob[] = [];
  private listeners = new Set<() => void>();
  private sequence = 0;
  private running = false;

  constructor(run: PrintRunner = defaultPrintRunner) {
    this.run = run;
  }

  /** `useSyncExternalStore` contract: same reference between changes. */
  getSnapshot = (): readonly PrintJob[] => this.jobs;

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
        } else {
          this.patch(next.id, { status: 'failed', finishedAt: Date.now(), error: result.message });
        }
      }
    } finally {
      this.running = false;
    }
  }
}

/** The app's one queue; tests construct their own with a fake runner. */
export const printQueue = new PrintQueue();
