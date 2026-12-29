import { useMemo, useState } from 'react';
import { useLabelStore } from '../../store/labelStore';
import { useDbConnectActions } from '../../hooks/useDbConnectActions';
import { extractSqlPlaceholders, resolveSqlTemplate } from '../../lib/runtimeSql';
import type { DbSourceRef } from '@lwlabel/core/types/DataSource';

interface Props {
  sourceRef: DbSourceRef;
  onConfirmed: () => void;
}

/** #331: prompts for `{{name}}` parameters in a saved raw SQL query before
 *  printing, resolves them into safe literals and re-fetches the dataset. */
export function RuntimeDbQueryStep({ sourceRef, onConfirmed }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const profiles = useLabelStore((s) => s.dbProfiles);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const { loadFromDb } = useDbConnectActions();
  const zh = locale.startsWith('zh');
  const placeholders = useMemo(() => extractSqlPlaceholders(sourceRef.rawSql), [sourceRef.rawSql]);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const p of placeholders) init[p.name] = '';
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profile = profiles.find((p) => p.id === sourceRef.profileId);
  const resolved = sourceRef.rawSql ? resolveSqlTemplate(sourceRef.rawSql, values) : null;
  const mappingOk = !columnMapping || !resolved;

  const confirm = async () => {
    if (busy) return;
    if (!profile) {
      setError(zh ? '找不到这条查询使用的数据库连接，请先在数据源设置中检查。' : 'The database connection for this query was not found. Check Data Sources first.');
      return;
    }
    if (!resolved) {
      setError(zh ? '请填写全部查询条件；数字类型条件只能输入数字。' : 'Fill every query parameter; numeric fields accept numbers only.');
      return;
    }
    setBusy(true);
    setError(null);
    const ok = await loadFromDb(profile, sourceRef.table, { rawSql: resolved });
    setBusy(false);
    if (ok) onConfirmed();
    else setError(zh ? '数据库重新查询失败，请检查连接或 SQL 条件。' : 'Database re-query failed. Check the connection or SQL parameters.');
  };

  return (
    <div className="flex flex-col gap-3 p-5 overflow-y-auto text-xs">
      <span className="text-sm font-semibold text-text">{zh ? '打印前查询条件' : 'Print-time query parameters'}</span>
      <p className="text-[11px] leading-relaxed text-muted">
        {zh
          ? '这条 SQL 带有运行时参数。打印前填入条件后将重新查询数据库，并用最新结果打印。'
          : 'This SQL query has runtime parameters. Enter them before printing to re-query the database and print fresh rows.'}
      </p>
      <div className="rounded border border-border bg-surface-2/40 px-3 py-2 font-mono text-[11px] text-muted break-all">
        {sourceRef.profileName} · {sourceRef.table}
      </div>
      <div className="grid gap-2">
        {placeholders.map((p) => (
          <label key={`${p.name}:${p.kind}`} className="flex flex-col gap-1">
            <span className="text-[11px] text-muted">
              {p.name} {p.kind === 'number' ? (zh ? '（数字）' : '(number)') : ''}
            </span>
            <input
              className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-text outline-none focus:border-accent"
              inputMode={p.kind === 'number' ? 'decimal' : 'text'}
              value={values[p.name] ?? ''}
              onChange={(e) => setValues((prev) => ({ ...prev, [p.name]: e.target.value }))}
              placeholder={`{{${p.token}}}`}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="text-[11px] text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy || !resolved}
          onClick={() => void confirm()}
          className="rounded bg-accent px-3 py-1.5 text-[11px] text-white disabled:opacity-40"
        >
          {busy ? (zh ? '正在查询…' : 'Querying…') : (zh ? '查询并继续打印' : 'Query & continue')}
        </button>
        {!mappingOk && <span className="text-[10px] text-amber-400">{zh ? '查询结果列需与当前字段映射兼容' : 'Result columns must match the mapping'}</span>}
      </div>
    </div>
  );
}