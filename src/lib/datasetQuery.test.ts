import { describe, it, expect } from 'vitest';
import {
  normalizeRowCopies,
  normalizeRowSelection,
  parseCopiesCell,
  queryDatasetRows,
  isBlankDatasetRow,
} from './datasetQuery';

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

  it('applies record range and skip after sorting', () => {
    expect(
      queryDatasetRows(rows, {
        search: '',
        sortColumn: 0,
        sortDirection: 'asc',
        rangeStart: 2,
        rangeEnd: 3,
      }),
    ).toEqual([1, 0]);
    expect(
      queryDatasetRows(rows, {
        search: '',
        sortColumn: 0,
        sortDirection: 'asc',
        rangeStart: 2,
        rangeEnd: 4,
        skip: 1,
      }),
    ).toEqual([0, 3]);
    expect(queryDatasetRows(rows, { search: '', sortColumn: null, sortDirection: 'asc', rangeStart: 4, rangeEnd: 2 })).toEqual([]);
  });

  it('de-duplicates by a column, keeping blank cells and the first non-empty value', () => {
    const table = [
      ['A', '1'],
      ['B', '2'],
      ['A', '3'],
      ['', '4'],
      ['', '5'],
    ];
    expect(
      queryDatasetRows(table, {
        search: '',
        sortColumn: null,
        sortDirection: 'asc',
        dedupeColumn: 0,
      }),
    ).toEqual([0, 1, 3, 4]);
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

describe('per-record copies', () => {
  it('parses positive integer cells and falls back to one for invalid or zero values', () => {
    expect(parseCopiesCell('3')).toBe(3);
    expect(parseCopiesCell(' 5 ')).toBe(5);
    expect(parseCopiesCell('0')).toBe(1);
    expect(parseCopiesCell('-2')).toBe(1);
    expect(parseCopiesCell('2.5')).toBe(1);
    expect(parseCopiesCell('abc')).toBe(1);
    expect(parseCopiesCell(undefined)).toBe(1);
  });

  it('caps absurd copy counts at 999', () => {
    expect(parseCopiesCell('100000')).toBe(999);
  });

  it('normalizes a copy vector to the row count and collapses all-ones to null', () => {
    expect(normalizeRowCopies([1, 1, 1], 3)).toBeNull();
    expect(normalizeRowCopies([2, 0, 99], 3)).toEqual([2, 1, 99]);
    expect(normalizeRowCopies([2, 4], 3)).toEqual([2, 4, 1]);
    expect(normalizeRowCopies(null, 3)).toBeNull();
  });
});
describe('isBlankDatasetRow (#340)', () => {
  it('treats empty and whitespace-only rows as blank but keeps rows with data', () => {
    expect(isBlankDatasetRow([])).toBe(true);
    expect(isBlankDatasetRow(['', '   ', '\t'])).toBe(true);
    expect(isBlankDatasetRow(['', 'A1'])).toBe(false);
    expect(isBlankDatasetRow(undefined)).toBe(true);
  });
});
