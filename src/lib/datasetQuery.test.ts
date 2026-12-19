import { describe, it, expect } from 'vitest';
import { normalizeRowSelection, queryDatasetRows } from './datasetQuery';

const rows = [
  ['B2', '2'],
  ['A10', '10'],
  ['A2', '2'],
  ['c1 sku', '30'],
];

describe('queryDatasetRows', () => {
  it('returns all original indexes when search and sort are empty', () => {
    expect(queryDatasetRows(rows, { search: '', sortColumn: null, sortDirection: 'asc' })).toEqual([0, 1, 2, 3]);
  });

  it('matches every whitespace-separated term across any cell, case-insensitively', () => {
    expect(queryDatasetRows(rows, { search: 'a2 2', sortColumn: null, sortDirection: 'asc' })).toEqual([2]);
    expect(queryDatasetRows(rows, { search: 'SKU 30', sortColumn: null, sortDirection: 'asc' })).toEqual([3]);
    expect(queryDatasetRows(rows, { search: 'missing', sortColumn: null, sortDirection: 'asc' })).toEqual([]);
  });

  it('sorts numerically/naturally and keeps original indexes', () => {
    expect(queryDatasetRows(rows, { search: '', sortColumn: 0, sortDirection: 'asc' })).toEqual([2, 1, 0, 3]);
    expect(queryDatasetRows(rows, { search: '', sortColumn: 1, sortDirection: 'desc' })).toEqual([3, 1, 0, 2]);
  });

  it('is stable for equal cells and ignores an invalid sort column', () => {
    expect(queryDatasetRows(rows, { search: '', sortColumn: 1, sortDirection: 'asc' })).toEqual([0, 2, 1, 3]);
    expect(queryDatasetRows(rows, { search: '', sortColumn: -1, sortDirection: 'asc' })).toEqual([0, 1, 2, 3]);
  });
});

describe('normalizeRowSelection', () => {
  it('dedupes, filters invalid indexes, and sorts ascending', () => {
    expect(normalizeRowSelection([3, 1, 1, -1, 9, 2], 4)).toEqual([1, 2, 3]);
  });

  it('returns the all-rows sentinel for null, undefined, or every row', () => {
    expect(normalizeRowSelection(null, 4)).toBeNull();
    expect(normalizeRowSelection(undefined, 4)).toBeNull();
    expect(normalizeRowSelection([0, 1, 2, 3], 4)).toBeNull();
  });

  it('keeps an empty selection distinct from all rows', () => {
    expect(normalizeRowSelection([], 4)).toEqual([]);
  });
});