import { useState } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { useLabelStore } from '../../store/labelStore';
import { usePrintQueue, usePrintQueuePaused } from '../../hooks/usePrintQueue';
import { printQueue } from '../../lib/printQueue';
import { printQueueStrings } from '../../locales/printQueueStrings';
import { printDiagnosisStrings } from '../../locales/printDiagnosisStrings';
import { diagnosePrintFailure } from '../../lib/printDiagnosis';
import type { PrintJobStatus } from '../../lib/printQueue';

const STATUS_CLS: Record<PrintJobStatus, string> = {
  queued: 'text-muted',
  sending: 'text-accent',
  done: 'text-emerald-600',
  failed: 'text-red-600',
};

const time = (t: number) =>
  new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Status-bar button plus a popover listing the local queue. */
export function PrintQueueButton() {
  const jobs = usePrintQueue();
  const paused = usePrintQueuePaused();
  const locale = useLabelStore((s) => s.locale);
  const setPrinterSettingsTab = useLabelStore((s) => s.setPrinterSettingsTab);
  const qs = printQueueStrings(locale);
  const ds = printDiagnosisStrings(locale);
  const [open, setOpen] = useState(false);

  const pending = jobs.filter((j) => j.status === 'queued' || j.status === 'sending').length;
  const failed = jobs.filter((j) => j.status === 'failed').length;
  const label = paused ? `${qs.button} ${qs.paused}` : pending > 0 ? `${qs.button} ${pending}` : failed > 0 ? `${qs.button} !${failed}` : qs.button;

  const statusText: Record<PrintJobStatus, string> = {
    queued: qs.statusQueued,
    sending: qs.statusSending,
    done: qs.statusDone,
    failed: qs.statusFailed,
  };

  return (
    <div className="relative">
      <button
        type="button"
        className={`rounded px-1.5 py-0.5 text-[11px] hover:bg-hover ${
          failed > 0 ? 'text-red-600' : pending > 0 ? 'text-accent' : 'text-muted'
        }`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {label}
      </button>
      {open && (
        <div className="absolute bottom-7 right-0 z-50 w-80 overflow-hidden rounded border border-border bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
            <span className="text-[12px] font-medium text-text">{qs.title}</span>
            <span className="flex items-center gap-2">
              {paused ? (
                <button
                  type="button"
                  className="rounded bg-accent px-1.5 py-0.5 text-[10px] text-white hover:opacity-90"
                  onClick={printQueue.resume}
                >
                  {qs.resume}
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded px-1 text-[11px] text-muted hover:bg-hover hover:text-text"
                  onClick={printQueue.pause}
                >
                  {qs.pause}
                </button>
              )}
              <button
                type="button"
                className="rounded px-1 text-[11px] text-muted hover:bg-hover hover:text-text"
                onClick={printQueue.clearFinished}
              >
                {qs.clear}
              </button>
            </span>
          </div>
          {paused && (
            <div role="status" className="border-b border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-600">
              {qs.pausedHint}
            </div>
          )}
          <div className="max-h-64 overflow-auto">
            {jobs.length === 0 ? (
              <p className="px-2 py-3 text-[11px] text-muted">{qs.empty}</p>
            ) : (
              [...jobs].reverse().map((job) => (
                <div key={job.id} className="border-b border-border/60 px-2 py-1.5 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-medium ${STATUS_CLS[job.status]}`}>
                      {statusText[job.status]}
                    </span>
                    <span className="truncate text-[11px] text-text" title={job.title}>
                      {job.title}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-muted">
                      {time(job.finishedAt ?? job.startedAt ?? job.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted">
                    <span className="truncate">{job.printer}</span>
                    {job.status === 'queued' && (
                      <span className="ml-auto flex shrink-0 items-center">
                        <button
                          type="button"
                          className="px-0.5 hover:text-text"
                          title={qs.moveUp}
                          aria-label={qs.moveUp}
                          onClick={() => printQueue.reorder(job.id, 'up')}
                        >
                          <ChevronUpIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="px-0.5 hover:text-text"
                          title={qs.moveDown}
                          aria-label={qs.moveDown}
                          onClick={() => printQueue.reorder(job.id, 'down')}
                        >
                          <ChevronDownIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="px-1 hover:text-text"
                          onClick={() => printQueue.cancel(job.id)}
                        >
                          {qs.cancel}
                        </button>
                      </span>
                    )}
                    {job.status === 'failed' && (
                      <button
                        type="button"
                        className="ml-auto shrink-0 hover:text-text"
                        onClick={() => printQueue.retry(job.id)}
                      >
                        {qs.retry}
                      </button>
                    )}
                  </div>
                  {job.error && <p className="mt-0.5 text-[10px] text-red-600">{job.error}</p>}
                  {job.status === 'failed' && (() => {
                    const diag = ds.kinds[diagnosePrintFailure(job.error)];
                    return (
                      <div className="mt-1 rounded border border-red-500/20 bg-red-500/5 px-1.5 py-1 text-[10px]">
                        <p className="font-medium text-red-600">{ds.title} · {diag.title}</p>
                        <p className="mt-0.5 leading-relaxed text-muted">{diag.hint}</p>
                        <button
                          type="button"
                          className="mt-0.5 text-accent hover:underline"
                          onClick={() => {
                            setOpen(false);
                            setPrinterSettingsTab('printTarget');
                          }}
                        >
                          {ds.openDoctor}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
