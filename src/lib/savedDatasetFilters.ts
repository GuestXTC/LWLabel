import type { DatasetFilterOp, DatasetFilterRule, DatasetQuery, DatasetSortDirection } from './datasetQuery';

export interface SavedDatasetFilter {
  name: string;
  query: DatasetQuery;
}

const STORAGE_KEY = 'lwlabel.dataset.filters.v1';
const MAX_NAME_LENGTH = 60;

const sortDirection = (value: unknown): DatasetSortDirection => (value === 'desc' ? 'desc' : 'asc');

const nullableIndex = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.trunc(value);
};

const nullablePositive = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return null;
  return Math.trunc(value);
};

const VALID_OPS = new Set<DatasetFilterOp>(['eq', 'neq', 'contains', 'notContains', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'notEmpty']);
function sanitizeRules(raw: unknown[]): DatasetFilterRule[] {
  const out: DatasetFilterRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const col = nullableIndex(r.column);
    if (col === null || typeof r.op !== 'string' || !VALID_OPS.has(r.op as DatasetFilterOp)) continue;
    out.push({ column: col, op: r.op as DatasetFilterOp, value: typeof r.value === 'string' ? r.value : '', ...(typeof r.value2 === 'string' ? { value2: r.value2 } : {}), ...(typeof r.id === 'string' ? { id: r.id } : {}) });
  }
  return out;
}
function sanitizeSortRules(raw: unknown[]): { column: number; direction: DatasetSortDirection }[] {
  const out: { column: number; direction: DatasetSortDirection }[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const col = nullableIndex(r.column);
    if (col !== null) out.push({ column: col, direction: sortDirection(r.direction) });
  }
  return out;
}
function sanitizeQuery(raw: unknown): DatasetQuery | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  const skipRaw = typeof q.skip === 'number' && Number.isFinite(q.skip) && q.skip > 0 ? Math.trunc(q.skip) : 0;
  return {
    search: typeof q.search === 'string' ? q.search : '',
    sortColumn: nullableIndex(q.sortColumn),
    sortDirection: sortDirection(q.sortDirection),
    rangeStart: nullablePositive(q.rangeStart),
    rangeEnd: nullablePositive(q.rangeEnd),
    skip: skipRaw,
    dedupeColumn: nullableIndex(q.dedupeColumn),
    ...(Array.isArray(q.rules) && q.rules.length > 0 ? { rules: sanitizeRules(q.rules) } : {}),
    ...(q.ruleCombine === 'OR' ? { ruleCombine: 'OR' as const } : {}),
    ...(Array.isArray(q.sortRules) && q.sortRules.length > 0 ? { sortRules: sanitizeSortRules(q.sortRules) } : {}),
    ...(q.crossFilter && typeof q.crossFilter === 'object' && Array.isArray((q.crossFilter as { allowedValues?: unknown }).allowedValues)
      ? { crossFilter: { localColumn: nullableIndex((q.crossFilter as { localColumn?: unknown }).localColumn) ?? 0, allowedValues: (q.crossFilter as { allowedValues: unknown[] }).allowedValues.filter((v): v is string => typeof v === 'string'), mode: (q.crossFilter as { mode?: unknown }).mode === 'notIn' ? 'notIn' as const : 'in' as const } }
      : {}),
  };
}

/** Loads saved filters from localStorage; corrupt entries are ignored. */
export function loadSavedDatasetFilters(): SavedDatasetFilter[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedDatasetFilter[] = [];
    const names = new Set<string>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const name = typeof (entry as { name?: unknown }).name === 'string' ? (entry as { name: string }).name.trim() : '';
      if (!name || names.has(name)) continue;
      const query = sanitizeQuery((entry as { query?: unknown }).query);
      if (!query) continue;
      names.add(name);
      out.push({ name, query });
    }
    return out;
  } catch {
    return [];
  }
}

function persist(filters: readonly SavedDatasetFilter[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
  } catch {
    /* storage unavailable or full — presets stay in-memory for this open */
  }
}

/** Saves (or replaces) a named preset and returns the updated list. */
export function saveDatasetFilter(name: string, query: DatasetQuery): SavedDatasetFilter[] {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!trimmed) return loadSavedDatasetFilters();
  const existing = loadSavedDatasetFilters().filter((entry) => entry.name !== trimmed);
  const next = [...existing, { name: trimmed, query: sanitizeQuery(query) ?? query }];
  persist(next);
  return next;
}

/** Removes a named preset and returns the updated list. */
export function deleteDatasetFilter(name: string): SavedDatasetFilter[] {
  const trimmed = name.trim();
  const next = loadSavedDatasetFilters().filter((entry) => entry.name !== trimmed);
  persist(next);
  return next;
}