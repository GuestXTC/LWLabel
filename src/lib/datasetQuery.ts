/** Pure query helpers for browsing an already-loaded dataset.
 *  Unlike the server-side DbQuery, these operate on session rows and return
 *  original row indexes, so selection remains stable while filtering/sorting. */

export type DatasetSortDirection = 'asc' | 'desc';

export interface DatasetQuery {
  search: string;
  sortColumn: number | null;
  sortDirection: DatasetSortDirection;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Returns original row indexes after applying the search terms (AND across
 *  whitespace-separated terms, each matching any cell) and column sort. */
export function queryDatasetRows(
  rows: readonly (readonly string[])[],
  query: DatasetQuery,
): number[] {
  const terms = query.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches: number[] = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index] ?? [];
    if (terms.length === 0) {
      matches.push(index);
      continue;
    }
    const cells = row.map((cell) => cell.toLowerCase());
    if (terms.every((term) => cells.some((cell) => cell.includes(term)))) matches.push(index);
  }

  const column = query.sortColumn;
  if (column === null || column < 0) return matches;
  const direction = query.sortDirection === 'desc' ? -1 : 1;
  return matches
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