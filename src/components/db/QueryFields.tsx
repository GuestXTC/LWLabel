import { PlusIcon, XMarkIcon } from '@heroicons/react/16/solid';
import { useLabelStore } from '../../store/labelStore';
import { dbQueryStrings } from '../../locales/dbQueryStrings';
import type { DbFilter, DbFilterOp } from '../../lib/db';
import type { QueryDraft } from './queryDraft';
import { inputCls } from '../Properties/styles';

const OPS: DbFilterOp[] = ['eq', 'ne', 'contains'];

/** Optional WHERE/ORDER BY/LIMIT rows for a server table. Column names are
 *  free text here and validated against the live headers in Rust. */
export function QueryFields({ value, onChange }: { value: QueryDraft; onChange: (next: QueryDraft) => void }) {
  const locale = useLabelStore((s) => s.locale);
  const q = dbQueryStrings(locale);
  const setFilter = (i: number, patch: Partial<DbFilter>) =>
    onChange({ ...value, filters: value.filters.map((f, n) => (n === i ? { ...f, ...patch } : f)) });

  return (
    <details className="rounded border border-border px-3 py-2">
      <summary className="cursor-pointer select-none text-[10px] uppercase tracking-wider text-muted">
        {q.title}
        {value.filters.length > 0 ? ` (${value.filters.length})` : ''}
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {value.filters.map((filter, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input
              className={`${inputCls} min-w-0 flex-1`}
              value={filter.column}
              onChange={(e) => setFilter(i, { column: e.target.value })}
              placeholder={q.column}
              aria-label={q.column}
            />
            <select
              className="rounded border border-border bg-surface px-1 py-1 text-[11px] text-text outline-none focus:border-accent"
              value={filter.op}
              onChange={(e) => setFilter(i, { op: e.target.value as DbFilterOp })}
              aria-label={q.op}
            >
              {OPS.map((op) => (
                <option key={op} value={op}>
                  {q[op]}
                </option>
              ))}
            </select>
            <input
              className={`${inputCls} min-w-0 flex-1`}
              value={filter.value}
              onChange={(e) => setFilter(i, { value: e.target.value })}
              placeholder={q.value}
              aria-label={q.value}
            />
            <button
              type="button"
              className="shrink-0 rounded p-1 text-muted hover:bg-hover hover:text-text"
              aria-label={q.remove}
              onClick={() => onChange({ ...value, filters: value.filters.filter((_, n) => n !== i) })}
            >
              <XMarkIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="flex items-center gap-1 self-start rounded border border-border px-2 py-1 text-[11px] text-muted hover:text-text"
          onClick={() => onChange({ ...value, filters: [...value.filters, { column: '', op: 'eq', value: '' }] })}
        >
          <PlusIcon className="h-3 w-3" />
          {q.add}
        </button>

        <div className="flex items-center gap-1.5">
          <input
            className={`${inputCls} min-w-0 flex-1`}
            value={value.orderBy}
            onChange={(e) => onChange({ ...value, orderBy: e.target.value })}
            placeholder={q.orderBy}
            aria-label={q.orderBy}
          />
          <select
            className="rounded border border-border bg-surface px-1 py-1 text-[11px] text-text outline-none focus:border-accent"
            value={value.descending ? 'desc' : 'asc'}
            onChange={(e) => onChange({ ...value, descending: e.target.value === 'desc' })}
            aria-label={q.direction}
          >
            <option value="asc">{q.asc}</option>
            <option value="desc">{q.desc}</option>
          </select>
          <input
            className={`${inputCls} w-20`}
            value={value.limit}
            onChange={(e) => onChange({ ...value, limit: e.target.value.replace(/[^\d]/g, '') })}
            placeholder={q.limit}
            inputMode="numeric"
            aria-label={q.limit}
          />
        </div>
        <p className="text-[9px] leading-snug text-muted">{q.hint}</p>
      </div>
    </details>
  );
}

