import { useState } from 'react';
import { ArrowLeftIcon, CircleStackIcon } from '@heroicons/react/16/solid';
import { useT } from '../../hooks/useT';
import { useLabelStore } from '../../store/labelStore';
import { dbQueryStrings } from '../../locales/dbQueryStrings';
import { useServerDbConnectActions } from '../../hooks/useServerDbConnectActions';
import { formatTemplate } from '../../lib/formatTemplate';
import { inputCls } from '../Properties/styles';
import { Select } from '../ui/Select';
import { NetworkDbFields } from '../db/NetworkDbFields';
import { dbTestQuery, type DbQuery, type NetworkDbDriver, type NetworkDbProfile } from '../../lib/db';
import { QueryFields } from '../db/QueryFields';
import { EMPTY_QUERY, queryOf, type QueryDraft } from '../db/queryDraft';

interface Props {
  driver: NetworkDbDriver;
  onBack: () => void;
  /** Runs the actual fetch (the wizard marks a success as its own load);
   *  true once the dataset applied. */
  onLoad: (profile: NetworkDbProfile, table: string, query?: DbQuery) => Promise<boolean>;
}

/** Renders the guided network-DB connect: endpoint form, Connect lists tables,
 *  pick one, Load. All connect/persist policy lives in the hook. */
export function ServerDbStep({ driver, onBack, onLoad }: Props) {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const qs = dbQueryStrings(locale);
  const tv = t.variables;
  const tc = t.connectData;
  const {
    fields,
    editFields,
    passwordDraft,
    editPassword,
    ready,
    tables,
    listError,
    busy,
    connect,
    loadTable,
    buildProfile,
  } = useServerDbConnectActions(driver);
  const [table, setTable] = useState('');
  const [draft, setDraft] = useState<QueryDraft>(EMPTY_QUERY);
  // A stale selection (listing changed underneath) falls back to the first entry.
  const chosen = tables !== null && tables.includes(table) ? table : tables?.[0] ?? '';

  return (
    <>
      <div className="flex flex-col gap-3 px-4 py-4 overflow-y-auto font-mono text-xs">
        <NetworkDbFields driver={driver} value={fields} onChange={editFields}>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] text-muted uppercase tracking-wider">
              {tv.dbPasswordLabel}
            </label>
            <input
              type="password"
              className={inputCls}
              value={passwordDraft}
              onChange={(e) => editPassword(e.target.value)}
              autoComplete="off"
            />
            <p className="text-[9px] text-muted leading-snug">{tv.dbPasswordStoredHint}</p>
          </div>
        </NetworkDbFields>

        {listError !== null && (
          <p className="text-[10px] text-amber-400 wrap-break-word">
            {formatTemplate(tv.dbTablesErrorFmt, { error: listError })}
          </p>
        )}

        {tables !== null && (
          <div className="flex flex-col gap-1">
            <label className="text-[10px] text-muted uppercase tracking-wider">
              {tv.dbTableLabel}
            </label>
            <Select<string>
              value={chosen}
              onChange={setTable}
              groups={[{ options: tables.map((name) => ({ value: name, label: name })) }]}
            />
            <QueryFields
              value={draft}
              onChange={setDraft}
              onTestSql={(sql) => dbTestQuery(buildProfile(), sql)}
            />
          </div>
        )}
      </div>

      <div className="flex justify-between items-center gap-2 px-4 py-3 border-t border-border shrink-0">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-mono text-muted hover:text-text hover:bg-surface-2 transition-colors"
        >
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          {tv.cancel}
        </button>
        {tables === null ? (
          <button
            onClick={connect}
            disabled={!ready || busy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono bg-accent text-bg hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            <CircleStackIcon className="w-3.5 h-3.5" />
            {tc.connect}
          </button>
        ) : (
          <button
            onClick={() => {
              if (draft.rawMode) {
                if (draft.rawSql.trim() !== '') loadTable(chosen || tables?.[0] || '', queryOf(draft), onLoad);
              } else if (chosen !== '') {
                loadTable(chosen, queryOf(draft), onLoad);
              }
            }}
            disabled={
              busy ||
              (draft.rawMode ? draft.rawSql.trim() === '' : chosen === '')
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono bg-accent text-bg hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            <CircleStackIcon className="w-3.5 h-3.5" />
            {draft.rawMode && draft.rawSql.trim() !== '' ? qs.rawLoad : tv.dbLoad}
          </button>
        )}
      </div>
    </>
  );
}


