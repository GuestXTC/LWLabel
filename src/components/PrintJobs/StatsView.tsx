import { useEffect, useState } from 'react';
import * as api from '../../lib/printJobsApi';
import type { PrintStatsBucket } from '../../lib/printJobsApi';
import type { ServerFailure } from '../../lib/serverClient';
import type { PrintJobsStrings } from '../../locales/printJobsStrings';
import type { PrintStatsStrings } from '../../locales/printStatsStrings';
import { printJobsFailureText } from './rows';

type Range = 'today' | 'week' | 'month' | 'all';

const startOfToday = (): Date => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const rangeFrom = (range: Range): string | undefined => {
  if (range === 'all') return undefined;
  const start = startOfToday();
  const days = range === 'today' ? 0 : range === 'week' ? 6 : 29;
  start.setDate(start.getDate() - days);
  return start.toISOString();
};

/** Totals plus five groupings, all read from the server print log. */
export function StatsView({ t, s }: { t: PrintJobsStrings; s: PrintStatsStrings }) {
  const [range, setRange] = useState<Range>('week');
  const [stats, setStats] = useState<api.PrintJobStats | null>(null);
  const [failure, setFailure] = useState<ServerFailure | null>(null);
  const [reloadAt, setReloadAt] = useState(0);
  const [settled, setSettled] = useState("");
  const requestKey = `${range}:${reloadAt}`;
  const loading = settled !== requestKey;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const from = rangeFrom(range);
      const made = await api.printJobStats({ ...(from ? { from } : {}), to: new Date().toISOString() });
      if (!alive) return;
      setStats(made.kind === 'ok' ? made.value : null);
      setFailure(made.kind === 'ok' ? null : made);
      setSettled(requestKey);
    })();
    return () => {
      alive = false;
    };
  }, [requestKey, range]);

  const cards = stats
    ? [
        { label: s.total, value: stats.total },
        { label: s.sent, value: stats.sent },
        { label: s.failed, value: stats.failed },
        { label: s.copies, value: stats.copies },
      ]
    : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-text">{s.title}</span>
        {(['today', 'week', 'month', 'all'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            className={`rounded border px-2 py-1 text-xs ${
              range === r ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted hover:text-text'
            }`}
          >
            {s[r]}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setReloadAt((n) => n + 1)}
          className="ml-auto rounded border border-border px-2 py-1 text-xs text-muted hover:text-text"
        >
          {t.refresh}
        </button>
      </div>

      {failure && <p className="mb-3 text-[11px] text-amber-700 dark:text-amber-400">{printJobsFailureText(failure, t)}</p>}
      {loading ? (
        <p className="p-6 text-xs text-muted">{s.loading}</p>
      ) : !stats || stats.total === 0 ? (
        <p className="p-6 text-xs text-muted">{s.empty}</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-4 gap-3">
            {cards.map((c) => (
              <div key={c.label} className="rounded border border-border bg-surface-2 px-3 py-2">
                <div className="text-[11px] text-muted">{c.label}</div>
                <div className="text-lg font-semibold text-text">{c.value.toLocaleString()}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Group title={s.byDay} rows={stats.byDay} s={s} max={62} />
            <Group title={s.byPrinter} rows={stats.byPrinter} s={s} />
            <Group title={s.byTemplate} rows={stats.byTemplate} s={s} />
            <Group title={s.byOperator} rows={stats.byOperator} s={s} />
            <Group title={s.byChannel} rows={stats.byChannel} s={s} />
          </div>
        </>
      )}
    </div>
  );
}

function Group({ title, rows, s, max = 8 }: { title: string; rows: PrintStatsBucket[]; s: PrintStatsStrings; max?: number }) {
  return (
    <section className="min-w-0">
      <h3 className="mb-1 text-xs font-medium text-text">{title}</h3>
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-b border-border text-left text-muted">
            <th className="py-1 pr-2 font-medium">{s.key}</th>
            <th className="py-1 pr-2 text-right font-medium">{s.groupTotal}</th>
            <th className="py-1 pr-2 text-right font-medium">{s.sent}</th>
            <th className="py-1 pr-2 text-right font-medium">{s.failed}</th>
            <th className="py-1 text-right font-medium">{s.copies}</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((r) => (
            <tr key={r.key} className="border-b border-border/50">
              <td className="max-w-[180px] truncate py-1 pr-2 text-text" title={r.key}>
                {r.key}
              </td>
              <td className="py-1 pr-2 text-right text-muted">{r.total}</td>
              <td className="py-1 pr-2 text-right text-emerald-600">{r.sent}</td>
              <td className={`py-1 pr-2 text-right ${r.failed > 0 ? 'text-red-600' : 'text-muted'}`}>{r.failed}</td>
              <td className="py-1 text-right text-muted">{r.copies}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

