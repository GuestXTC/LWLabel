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
  rules?: DatasetFilterRule[];
  ruleCombine?: DatasetFilterCombine;
  sortRules?: { column: number; direction: DatasetSortDirection }[];
  crossFilter?: { localColumn: number; allowedValues: string[]; mode?: 'in' | 'notIn' } | null;
}

export type DatasetFilterOp = 'eq' | 'neq' | 'contains' | 'notContains' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'empty' | 'notEmpty';
export type DatasetFilterCombine = 'AND' | 'OR';
export interface DatasetFilterRule {
  id?: string;
  column: number;
  op: DatasetFilterOp;
  value?: string;
  value2?: string;
}
export function matchDatasetFilterRule(cell: string, rule: DatasetFilterRule): boolean {
  const v = cell, target = rule.value ?? '', lv = v.toLowerCase(), lt = target.toLowerCase();
  switch (rule.op) {
    case 'eq': return lv === lt;
    case 'neq': return lv !== lt;
    case 'contains': return lv.includes(lt);
    case 'notContains': return !lv.includes(lt);
    case 'empty': return v.trim() === '';
    case 'notEmpty': return v.trim() !== '';
    case 'gt': case 'gte': case 'lt': case 'lte': {
      const nv = Number(v.trim()), nt = Number(target.trim());
      const useNum = v.trim() !== '' && target.trim() !== '' && Number.isFinite(nv) && Number.isFinite(nt);
      const cmp = useNum ? (nv - nt) : collator.compare(v, target);
      if (rule.op === 'gt') return cmp > 0;
      if (rule.op === 'gte') return cmp >= 0;
      if (rule.op === 'lt') return cmp < 0;
      return cmp <= 0;
    }
    case 'between': {
      const v2 = rule.value2 ?? target;
      const nv = Number(v.trim()), n1 = Number(target.trim()), n2 = Number(v2.trim());
      if (v.trim() !== '' && Number.isFinite(nv) && Number.isFinite(n1) && Number.isFinite(n2)) {
        return nv >= Math.min(n1, n2) && nv <= Math.max(n1, n2);
      }
      return collator.compare(v, target) >= 0 && collator.compare(v, v2) <= 0;
    }
    default: return true;
  }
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

  const rules = (query.rules ?? []).filter((r) => Number.isInteger(r.column) && r.column >= 0);
  if (rules.length > 0) {
    const combine = query.ruleCombine === 'OR' ? 'OR' : 'AND';
    matches = matches.filter((index) => {
      const row = rows[index] ?? [];
      const results = rules.map((r) => matchDatasetFilterRule(row[r.column] ?? '', r));
      return combine === 'OR' ? results.some(Boolean) : results.every(Boolean);
    });
  }
  const cf = query.crossFilter;
  if (cf && Number.isInteger(cf.localColumn) && cf.localColumn >= 0 && cf.allowedValues.length > 0) {
    const allowed = new Set(cf.allowedValues.map((v) => v.toLowerCase()));
    const notIn = cf.mode === 'notIn';
    matches = matches.filter((index) => {
      const has = allowed.has((rows[index]?.[cf.localColumn] ?? '').toLowerCase());
      return notIn ? !has : has;
    });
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

  const sortRules = (query.sortRules ?? []).filter((r) => Number.isInteger(r.column) && r.column >= 0);
  if (sortRules.length > 0) {
    matches = matches
      .map((index, order) => ({ index, order }))
      .sort((a, b) => {
        for (const sr of sortRules) {
          const av = rows[a.index]?.[sr.column] ?? '';
          const bv = rows[b.index]?.[sr.column] ?? '';
          const dir = sr.direction === 'desc' ? -1 : 1;
          const cmp = collator.compare(av, bv) * dir;
          if (cmp !== 0) return cmp;
        }
        return a.order - b.order;
      })
      .map((entry) => entry.index);
  }
  const column = query.sortColumn;
  if (sortRules.length === 0 && column !== null && column >= 0) {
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

export function datasetColumnUniqueValues(rows: readonly (readonly string[])[], colIndex: number): string[] {
  const out: string[] = [], seen = new Set<string>();
  for (const row of rows) {
    const v = row[colIndex] ?? '';
    if (!seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}

export function filterDatasetIndicesByFormAnswers(
  rows: readonly (readonly string[])[],
  headers: readonly string[],
  fields: readonly { id: string; filterColumn?: string }[],
  answers: Record<string, string>,
): number[] {
  const active: { col: number; value: string }[] = [];
  for (const f of fields) {
    const raw = (f.filterColumn ?? '').trim();
    if (!raw) continue;
    const answer = (answers[f.id] ?? '').trim();
    if (!answer) continue;
    const byIndex = /^\d+$/.test(raw) ? Number(raw) : headers.indexOf(raw);
    if (byIndex >= 0) active.push({ col: byIndex, value: answer });
  }
  if (active.length === 0) return rows.map((_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (active.every((f) => (row[f.col] ?? '').toLowerCase() === f.value.toLowerCase())) out.push(i);
  }
  return out;
}

export function crossFilterAllowedValues(
  extRows: readonly (readonly string[])[],
  valueCol: number,
  gateCol?: number | null,
  gateValue?: string,
): string[] {
  const set = new Set<string>();
  for (const row of extRows) {
    if (gateCol !== undefined && gateCol !== null && gateCol >= 0 && gateValue !== undefined && gateValue !== '') {
      if ((row[gateCol] ?? '') !== gateValue) continue;
    }
    const v = row[valueCol] ?? '';
    if (v !== '') set.add(v);
  }
  return [...set];
}

