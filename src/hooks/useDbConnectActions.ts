import { useLabelStore } from '../store/labelStore';
import { loadFetchedDataset, currentDataContext, isCurrentDataContext } from '../store/datasetActions';
import { dbFetchDataset, awaitCredWrites } from '../lib/db';
import { readDbCache, writeDbCache } from '../lib/dbCache';
import { formatTemplate } from '../lib/formatTemplate';
import { useT } from './useT';
import type { DbProfile, DbQuery } from '../lib/db';
import type { DatasetInput } from '@lwlabel/core/types/DataSource';

/** The disconnect policy stored on the design's db link, when it matches the
 *  fetch being attempted. A fresh fetch (no saved link yet) defaults to abort. */
function offlinePolicyFor(profileId: string, table: string, rawSql: string | undefined): 'cache' | 'abort' {
  const ref = useLabelStore.getState().dataSourceRef;
  if (!ref || ref.kind !== 'db') return 'abort';
  if (ref.profileId !== profileId || ref.table !== table) return 'abort';
  if ((ref.rawSql?.trim() ?? '') !== (rawSql?.trim() ?? '')) return 'abort';
  return ref.offlineFallback ?? 'abort';
}

/** Fetch-and-load flow shared by the connect modal and the reconnect chip. */
export function useDbConnectActions() {
  const t = useT();

  const loadFromDb = async (profile: DbProfile, table: string, query?: DbQuery): Promise<boolean> => {
    // Sample BEFORE awaitCredWrites: a document loaded while a password write is
    // pending must supersede this fetch, not be seen as the current context.
    const token = currentDataContext();
    const prevRef = useLabelStore.getState().dataSourceRef;
    const keepRefreshBeforePrint =
      prevRef?.kind === 'db' &&
      prevRef.profileId === profile.id &&
      prevRef.table === table &&
      (prevRef.rawSql?.trim() ?? '') === (query?.rawSql?.trim() ?? '') &&
      prevRef.refreshBeforePrint === true;
    const policy = offlinePolicyFor(profile.id, table, query?.rawSql);
    const cacheRef = {
      profileId: profile.id,
      table,
      rawSql: query?.rawSql,
      ...(query
        ? {
            queryKey: JSON.stringify([
              query.filters ?? [],
              query.orderBy ?? null,
              query.descending ?? false,
              query.limit ?? null,
            ]),
          }
        : {}),
    };
    try {
      // Any pending password write (from the settings tab) must land before we
      // connect, or the Rust keychain read could see the old/absent secret.
      await awaitCredWrites();
      // Returns false if a newer dataset op superseded this fetch mid-flight,
      // so the caller (settings tab) doesn't close as if it had loaded.
      return await loadFetchedDataset(async (): Promise<DatasetInput> => {
        const result = await dbFetchDataset(profile, table, query);
        if (result.source.kind === 'db') {
          if (keepRefreshBeforePrint) result.source.refreshBeforePrint = true;
          writeDbCache(cacheRef, {
            headers: result.headers,
            rows: result.rows,
            truncated: result.source.truncated,
          });
          if (policy === 'cache') result.source.offlineFallback = 'cache';
        }
        return result;
      }, token);
    } catch (e) {
      if (policy === 'cache') {
        const hit = readDbCache(cacheRef);
        if (hit) {
          if (!isCurrentDataContext(token)) return false;
          // Apply directly: the cached headers came from this same query, so
          // asking "replace dataset?" would only interrupt an automatic fallback.
          useLabelStore.getState().loadDataset({
            headers: hit.headers,
            rows: hit.rows,
            source: {
              kind: 'db',
              profileId: profile.id,
              profileName: profile.name,
              table,
              ...(query?.rawSql?.trim() ? { rawSql: query.rawSql } : {}),
              ...(keepRefreshBeforePrint ? { refreshBeforePrint: true } : {}),
              fetchedAt: new Date().toISOString(),
              rowCount: hit.rows.length,
              truncated: hit.truncated,
              offlineFallback: 'cache',
            },
          });
          useLabelStore.getState().clearUserError();
          return true;
        }
      }
      useLabelStore
        .getState()
        .setUserError(formatTemplate(t.variables.dbFetchErrorFmt, { error: String(e) }));
      return false;
    }
  };

  /** One-click re-fetch for a design-file db link; falls back to the
   *  data-sources settings tab when the referenced profile no longer exists
   *  on this machine. */
  const reconnect = () => {
    const { dataSourceRef, dbProfiles, setPrinterSettingsTab, setUserError } =
      useLabelStore.getState();
    if (!dataSourceRef || dataSourceRef.kind !== 'db') return;
    const profile = dbProfiles.find((p) => p.id === dataSourceRef.profileId);
    if (!profile) {
      setUserError(t.variables.dbReconnectMissingProfile);
      setPrinterSettingsTab('dataSources');
      return;
    }
    void loadFromDb(profile, dataSourceRef.table, dataSourceRef.rawSql ? { rawSql: dataSourceRef.rawSql } : undefined);
  };

  return { loadFromDb, reconnect };
}