/** Pure query helpers for browsing an already-loaded dataset.
 *  Unlike the server-side DbQuery, these operate on session rows and return
 *  original row indexes, so selection remains stable while filtering/sorting. */

export type DatasetSortDirection = 'asc' | 'desc';

/** Maximum per-record copies accepted from a data column. */
export const MAX_ROW_COPIES = 999;

export interface DatasetQuery {
  search: string;
  sortColumn: number | null;
  sortDirection: DatasetSortDirection;
  /** 1-based inclusive position range in the filtered/sorted result list. */
  rangeStart?: number | null;
  rangeEnd?: number | null;
  /** Number of records skipped from the front after the range is applied. */
  skip?: number;
  /** Keep only the first row for each non-empty value of this column. */
  dedupeColumn?: number | null;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const positiveInt = (value: number | null | undefined): number | null => {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const n = Math.trunc(value);
  return n > 0 ? n : null;
};

/** Returns original row indexes after applying search, optional de-duplication,
 *  column sort, the record range and skip count. Search terms are ANDed and
 *  match any cell; de-duplication keeps the first non-empty value in source
 *  order before sorting. */
export function queryDatasetRows(
  rows: readonly (readonly string[])[],
  query: DatasetQuery,
): number[] {
  const terms = query.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let matches: number[] = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index] ?? [];
    if (terms.length === 0) {
      matches.push(index);
      continue;
    }
    const cells = row.map((cell) => cell.toLowerCase());
    if (terms.every((term) => cells.some((cell) => cell.includes(term)))) matches.push(index);
  }

  const dedupeColumn = query.dedupeColumn;
  if (dedupeColumn !== null && dedupeColumn !== undefined && dedupeColumn >= 0) {
    const seen = new Set<string>();
    matches = matches.filter((index) => {
      const value = rows[index]?.[dedupeColumn] ?? '';
      if (value === '') return true;
      if (seen.has(value)) return false;
      seen.add(value);
      return true;
    });
  }

  const column = query.sortColumn;
  if (column !== null && column >= 0) {
    const direction = query.sortDirection === 'desc' ? -1 : 1;
    matches = matches
      .map((index, order) => ({ index, order }))
      .sort((a, b) => {
        const av = rows[a.index]?.[column] ?? '';
        const bv = rows[b.index]?.[column] ?? '';
        const byCell = collator.compare(av, bv);
        if (byCell !== 0) return byCell * direction;
        return a.order - b.order;
      })
      .map((entry) => entry.index);
  }

  const start = positiveInt(query.rangeStart);
  const end = positiveInt(query.rangeEnd);
  if (start !== null || end !== null) {
    const from = (start ?? 1) - 1;
    const to = end ?? matches.length;
    matches = from >= to ? [] : matches.slice(from, to);
  }

  const skip = Math.max(0, Math.trunc(query.skip ?? 0));
  if (skip > 0) matches = matches.slice(skip);
  return matches;
}

/** Normalizes a saved selection: unique, in-range indexes sorted ascending.
 *  Returns null when every row is selected (the "all rows" sentinel). */
export function normalizeRowSelection(
  selection: readonly number[] | null | undefined,
  rowCount: number,
): number[] | null {
  if (selection === null || selection === undefined) return null;
  const unique = [...new Set(selection)]
    .filter((index) => Number.isInteger(index) && index >= 0 && index < rowCount)
    .sort((a, b) => a - b);
  return unique.length === rowCount && rowCount > 0 ? null : unique;
}

/** True when a dataset record has no non-whitespace content in any column. */
export function isBlankDatasetRow(row: readonly string[] | undefined): boolean {
  return !row || row.every((cell) => cell.trim() === '');
}

/** Parses a per-record copies cell. Invalid, empty or zero values fall back to
 *  one copy; values above {@link MAX_ROW_COPIES} are capped. */
export function parseCopiesCell(value: string | null | undefined): number {
  const trimmed = (value ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(MAX_ROW_COPIES, parsed);
}

/** Normalizes one copy count per original dataset row. Returns null when every
 *  row prints once (the "no per-record override" sentinel). */
export function normalizeRowCopies(
  copies: readonly number[] | null | undefined,
  rowCount: number,
): number[] | null {
  if (copies === null || copies === undefined) return null;
  const out: number[] = [];
  let hasOverride = false;
  for (let index = 0; index < rowCount; index++) {
    const raw = copies[index];
    const count =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.min(MAX_ROW_COPIES, Math.max(1, Math.trunc(raw)))
        : 1;
    if (count !== 1) hasOverride = true;
    out.push(count);
  }
  return hasOverride ? out : null;
}