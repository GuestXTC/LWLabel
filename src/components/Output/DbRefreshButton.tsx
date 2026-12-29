import { useState } from 'react';
import { useLabelStore } from '../../store/labelStore';
import { useDbConnectActions } from '../../hooks/useDbConnectActions';
import { extractSqlPlaceholders } from '../../lib/runtimeSql';

/** #343: one-click re-fetch of the current database source from the print
 *  dialog. Uses the resolved SQL stored with the loaded dataset, so runtime
 *  query parameters stay bound. */
export function DbRefreshButton() {
  const locale = useLabelStore((s) => s.locale);
  const dataSourceRef = useLabelStore((s) => s.dataSourceRef);
  const dataset = useLabelStore((s) => s.dataset);
  const profiles = useLabelStore((s) => s.dbProfiles);
  const { loadFromDb } = useDbConnectActions();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const zh = locale.startsWith('zh');
  if (!dataSourceRef || dataSourceRef.kind !== 'db') return null;
  const rawSql =
    dataset?.source.kind === 'db' && dataset.source.rawSql
      ? dataset.source.rawSql
      : dataSourceRef.rawSql;
  const hasUnresolved = extractSqlPlaceholders(rawSql).length > 0;
  const profile = profiles.find((p) => p.id === dataSourceRef.profileId);

  const refresh = async () => {
    if (busy) return;
    if (!profile) {
      setMessage(zh ? '找不到数据库连接' : 'Connection not found');
      return;
    }
    if (hasUnresolved) {
      setMessage(zh ? '请先完成查询条件' : 'Fill query parameters first');
      return;
    }
    setBusy(true);
    setMessage('');
    const ok = await loadFromDb(profile, dataSourceRef.table, rawSql ? { rawSql } : undefined);
    setBusy(false);
    setMessage(ok ? (zh ? '已刷新数据库' : 'Database refreshed') : (zh ? '刷新失败' : 'Refresh failed'));
  };

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border text-[10px] text-muted">
      <button
        type="button"
        disabled={busy || hasUnresolved}
        onClick={() => void refresh()}
        className="rounded border border-border px-2 py-0.5 text-text hover:bg-surface-2 disabled:opacity-40"
        title={hasUnresolved ? (zh ? '先填写查询条件' : 'Fill query parameters first') : undefined}
      >
        {busy ? (zh ? '刷新中…' : 'Refreshing…') : (zh ? '刷新数据库' : 'Refresh database')}
      </button>
      {message && <span className={message.includes('失败') || message.includes('failed') ? 'text-danger' : 'text-accent'}>{message}</span>}
    </div>
  );
}