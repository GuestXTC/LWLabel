import type { DbFilter, DbQuery } from '../../lib/db';

/** Editable state of the query block; `limit` stays a string so it can be empty. */
export interface QueryDraft {
  filters: DbFilter[];
  orderBy: string;
  descending: boolean;
  limit: string;
}

export const EMPTY_QUERY: QueryDraft = { filters: [], orderBy: '', descending: false, limit: '' };

/** Drops blank rows and empty fields; returns undefined when nothing is set. */
export function queryOf(draft: QueryDraft): DbQuery | undefined {
  const filters = draft.filters.filter((f) => f.column.trim() !== '' && f.value !== '');
  const parsed = draft.limit === '' ? undefined : Number(draft.limit);
  const limit = parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined;
  if (filters.length === 0 && draft.orderBy.trim() === '' && limit === undefined) return undefined;
  return {
    ...(filters.length > 0 ? { filters } : {}),
    ...(draft.orderBy.trim() !== '' ? { orderBy: draft.orderBy.trim() } : {}),
    descending: draft.descending,
    ...(limit !== undefined ? { limit } : {}),
  };
}
