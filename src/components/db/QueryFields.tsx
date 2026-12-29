import { useState } from 'react';
import { PlusIcon, XMarkIcon } from '@heroicons/react/16/solid';
import { useLabelStore } from '../../store/labelStore';
import { dbQueryStrings } from '../../locales/dbQueryStrings';
import type { DbFilter, DbFilterOp } from '../../lib/db';
import type { QueryDraft } from './queryDraft';
import { inputCls } from '../Properties/styles';

const OPS: DbFilterOp[] = ['eq', 'ne', 'contains'];

interface Props {
  value: QueryDraft;
  onChange: (next: QueryDraft) => void;
  /** Validate the SQL and return its output column names (does not run it). */
  onTestSql?: (sql: string) => Promise<string[]>;
}

/** Optional WHERE/ORDER BY/LIMIT rows, or a hand-written read-only SQL mode for
 *  a server table. Visual column names are validated against live headers in
 *  Rust; raw SQL is restricted there to one SELECT/WITH statement. */
export function QueryFields({ value, onChange, onTestSql }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const q = dbQueryStrings(locale);
  const [testing, setTesting] = useState(false);
  const [testedSql, setTestedSql] = useState<string | null>(null);
  const [fields, setFields] = useState<string[] | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const setFilter = (i: number, patch: Partial<DbFilter>) =>
    onChange({ ...value, filters: value.filters.map((f, n) => (n === i ? { ...f, ...patch } : f)) });

  const editRaw = (rawSql: string) => {
    setFields(null);
    setTestError(null);
    setTestedSql(null);
    onChange({ ...value, rawSql });
  };

  const testSql = async () => {
    if (!onTestSql || testing) return;
    const sql = value.rawSql.trim();
    if (sql === '') {
      setTestError(q.rawRequired);
      return;
    }
    setTesting(true);
    setTestError(null);
    setFields(null);
    try {
      const names = await onTestSql(sql);
      setFields(names);
      setTestedSql(sql);
    } catch (e) {
      setTestError(String(e));
    }
    setTesting(false);
  };

  return (
    <details className="rounded border border-border px-3 py-2">
      <summary className="cursor-pointer select-none text-[10px] uppercase tracking-wider text-muted">
        {q.title}
        {value.rawMode
          ? value.rawSql.trim() !== ''
            ? ' · SQL'
            : ''
          : value.filters.length > 0
            ? ` (${value.filters.length})`
            : ''}
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex gap-1 self-start rounded border border-border p-0.5" role="tablist">
          {(
            [
              [false, q.modeVisual],
              [true, q.modeRaw],
            ] as const
          ).map(([raw, label]) => (
            <button
              key={String(raw)}
              type="button"
              role="tab"
              aria-selected={value.rawMode === raw}
              className={`rounded px-2 py-0.5 text-[10px] ${
                value.rawMode === raw ? 'bg-accent text-bg' : 'text-muted hover:text-text'
              }`}
              onClick={() => onChange({ ...value, rawMode: raw })}
            >
              {label}
            </button>
          ))}
        </div>

        {value.rawMode ? (
          <>
            <textarea
              className={`${inputCls} min-h-24 resize-y font-mono text-[11px] leading-snug`}
              value={value.rawSql}
              onChange={(e) => editRaw(e.target.value)}
              placeholder={q.rawPlaceholder}
              aria-label={q.modeRaw}
              spellCheck={false}
            />
            <p className="text-[9px] leading-snug text-muted">{q.rawHint}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!onTestSql || testing}
                onClick={() => void testSql()}
                className="rounded border border-border px-2 py-1 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
              >
                {testing ? q.testing : q.testSql}
              </button>
              <div className="flex items-center gap-1">
                <input
                  className={`${inputCls} w-20`}
                  value={value.limit}
                  onChange={(e) => onChange({ ...value, limit: e.target.value.replace(/[^\d]/g, '') })}
                  placeholder={q.limit}
                  inputMode="numeric"
                  aria-label={q.limit}
                />
              </div>
            </div>
            {fields !== null && testedSql !== null && (
              <div className="rounded border border-border/60 bg-surface-2/40 px-2 py-1.5 text-[10px]">
                <span className="text-muted">{q.fieldsFound}: </span>
                <span className="text-text">{fields.join(', ')}</span>
              </div>
            )}
            {testError !== null && (
              <p className="text-[10px] leading-snug text-amber-400 break-words">{testError}</p>
            )}
          </>
        ) : (
          <>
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
          </>
        )}
      </div>
    </details>
  );
}