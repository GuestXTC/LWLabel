import { describe, expect, it } from 'vitest';
import { PrintQueue, type PrintJob } from './printQueue';
import type { LocalPrintResult } from './localPrint';

interface Gate {
  promise: Promise<LocalPrintResult>;
  resolve: (r: LocalPrintResult) => void;
}

const gate = (): Gate => {
  let resolve!: (r: LocalPrintResult) => void;
  const promise = new Promise<LocalPrintResult>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const gateAt = (gates: Gate[], i: number): Gate => {
  const g = gates[i];
  if (!g) throw new Error('missing gate');
  return g;
};

const jobAt = (q: PrintQueue, i: number): PrintJob => {
  const j = q.getSnapshot()[i];
  if (!j) throw new Error('missing job');
  return j;
};

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
};

const input = (title: string) => ({ title, printer: 'Zebra', kind: 'zpl' as const, payload: `^XA^FD${title}^FS^XZ` });

describe('PrintQueue', () => {
  it('sends one job at a time in arrival order', async () => {
    const gates: Gate[] = [];
    const seen: PrintJob[] = [];
    const q = new PrintQueue((job) => {
      seen.push(job);
      const g = gate();
      gates.push(g);
      return g.promise;
    });
    q.enqueue(input('A'));
    q.enqueue(input('B'));
    await flush();
    expect(seen.map((j) => j.title)).toEqual(['A']);
    gateAt(gates, 0).resolve({ kind: 'sent' });
    await flush();
    expect(seen.map((j) => j.title)).toEqual(['A', 'B']);
    gateAt(gates, 1).resolve({ kind: 'sent' });
    await flush();
    expect(q.getSnapshot().map((j) => j.status)).toEqual(['done', 'done']);
    expect(jobAt(q, 0).attempts).toBe(1);
  });

  it('snapshots the design origin so the print log can name the file', async () => {
    const seen: PrintJob[] = [];
    const q = new PrintQueue((job) => {
      seen.push(job);
      return Promise.resolve({ kind: 'sent' });
    });
    q.enqueue({
      ...input('箱贴'),
      source: { fileName: '箱贴-越阳', filePath: 'E:/标签/箱贴-越阳.zpl', copies: 2 },
    });
    await flush();
    expect(seen[0]?.source).toEqual({
      fileName: '箱贴-越阳',
      filePath: 'E:/标签/箱贴-越阳.zpl',
      copies: 2,
    });
    expect(q.getSnapshot()[0]?.source?.fileName).toBe('箱贴-越阳');
  });

  it('pauses queued jobs after a failure when pauseOnFailure is enabled', async () => {
    const gates: Gate[] = [];
    const q = new PrintQueue(
      () => {
        const g = gate();
        gates.push(g);
        return g.promise;
      },
      { pauseOnFailure: true },
    );
    q.enqueue(input('A'));
    q.enqueue(input('B'));
    await flush();
    gateAt(gates, 0).resolve({ kind: 'error', message: 'paper jam' });
    await flush();
    expect(q.getPaused()).toBe(true);
    expect(gates).toHaveLength(1);
    expect(q.getSnapshot().map((j) => j.status)).toEqual(['failed', 'queued']);
    q.resume();
    await flush();
    expect(q.getPaused()).toBe(false);
    expect(gates).toHaveLength(2);
    gateAt(gates, 1).resolve({ kind: 'sent' });
    await flush();
    expect(q.getSnapshot().map((j) => j.status)).toEqual(['failed', 'done']);
  });

  it('parks a failed job and keeps draining the rest', async () => {
    const gates: Gate[] = [];
    const q = new PrintQueue(() => {
      const g = gate();
      gates.push(g);
      return g.promise;
    });
    q.enqueue(input('A'));
    q.enqueue(input('B'));
    await flush();
    gateAt(gates, 0).resolve({ kind: 'error', message: 'printer offline' });
    await flush();
    expect(gates).toHaveLength(2);
    expect(jobAt(q, 0)).toMatchObject({ status: 'failed', error: 'printer offline' });
    gateAt(gates, 1).resolve({ kind: 'sent' });
    await flush();
    expect(jobAt(q, 1).status).toBe('done');
  });

  it('retries a failed job at the back of the line', async () => {
    const gates: Gate[] = [];
    const q = new PrintQueue(() => {
      const g = gate();
      gates.push(g);
      return g.promise;
    });
    q.enqueue(input('A'));
    q.enqueue(input('B'));
    await flush();
    gateAt(gates, 0).resolve({ kind: 'error', message: 'jam' });
    await flush();
    q.retry('q1');
    await flush();
    expect(gates).toHaveLength(2);
    expect(q.getSnapshot().find((j) => j.id === 'q1')?.status).toBe('queued');
    gateAt(gates, 1).resolve({ kind: 'sent' });
    await flush();
    expect(gates).toHaveLength(3);
    // q1 now runs after q2 finished.
    expect(q.getSnapshot().find((j) => j.id === 'q1')?.status).toBe('sending');
    expect(q.getSnapshot().find((j) => j.id === 'q1')?.attempts).toBe(2);
  });

  it('cancels a queued job but not a sending one', async () => {
    const gates: Gate[] = [];
    const q = new PrintQueue(() => {
      const g = gate();
      gates.push(g);
      return g.promise;
    });
    q.enqueue(input('A'));
    q.enqueue(input('B'));
    await flush();
    q.cancel('q1');
    q.cancel('q2');
    expect(q.getSnapshot().map((j) => j.id)).toEqual(['q1']);
    gateAt(gates, 0).resolve({ kind: 'sent' });
    await flush();
    expect(gates).toHaveLength(1);
  });

  it('clearFinished keeps failed jobs for inspection', async () => {
    const q = new PrintQueue((job) =>
      Promise.resolve(job.title === 'bad' ? { kind: 'error', message: 'x' } : { kind: 'sent' }),
    );
    q.enqueue(input('ok'));
    q.enqueue(input('bad'));
    await flush();
    q.clearFinished();
    expect(q.getSnapshot().map((j) => j.title)).toEqual(['bad']);
  });

  it('honours a synchronous runner throw as a failure', async () => {
    const q = new PrintQueue(() => {
      throw new Error('boom');
    });
    q.enqueue(input('A'));
    await flush();
    expect(jobAt(q, 0)).toMatchObject({ status: 'failed', error: 'boom' });
  });
});

