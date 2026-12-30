// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  queryDatasetRows,
  datasetColumnUniqueValues,
  filterDatasetIndicesByFormAnswers,
  crossFilterAllowedValues,
  type DatasetQuery,
} from './datasetQuery';
import { saveDatasetFilter, loadSavedDatasetFilters, deleteDatasetFilter } from './savedDatasetFilters';
import type { PrintFormField } from '@lwlabel/core/types/PrintForm';

const rows = [
  ['10', 'A', 'red'],
  ['20', 'B', 'blue'],
  ['30', 'A', 'blue'],
  ['40', 'C', 'green'],
];

describe('Batch 1 dataset query & filter (#332/333/335/336/344)', () => {
  beforeEach(() => localStorage.clear());

  it('supports multi-rule AND/OR, between bounds and crossFilter in/notIn', () => {
    const base: DatasetQuery = { search: '', sortColumn: null, sortDirection: 'asc', rangeStart: null, rangeEnd: null, dedupeColumn: null, skip: 0 };
    const rules = queryDatasetRows(rows, { ...base, rules: [
      { column: 0, op: 'between', value: '15', value2: '35' },
      { column: 2, op: 'eq', value: 'blue' },
    ], ruleCombine: 'AND' });
    expect(rules).toEqual([1, 2]);

    const orQ = queryDatasetRows(rows, { ...base, rules: [
      { column: 0, op: 'eq', value: '10' },
      { column: 2, op: 'eq', value: 'green' },
    ], ruleCombine: 'OR' });
    expect(orQ).toEqual([0, 3]);

    const crossIn = queryDatasetRows(rows, { ...base, crossFilter: { localColumn: 2, allowedValues: ['BLUE'], mode: 'in' } });
    expect(crossIn).toEqual([1, 2]);
    const crossOut = queryDatasetRows(rows, { ...base, crossFilter: { localColumn: 2, allowedValues: ['blue'], mode: 'notIn' } });
    expect(crossOut).toEqual([0, 3]);
    expect(queryDatasetRows(rows, { ...base, crossFilter: { localColumn: 2, allowedValues: [] } }).length).toBe(4);
  });

  it('multi-column sortRules sort stably by priority and default query shape is unchanged', () => {
    const base: DatasetQuery = { search: '', sortColumn: null, sortDirection: 'asc', rangeStart: null, rangeEnd: null, dedupeColumn: null, skip: 0 };
    expect(Object.keys(base).length).toBe(7);
    const sorted = queryDatasetRows(rows, { ...base, sortRules: [{ column: 1, direction: 'asc' }, { column: 0, direction: 'desc' }] });
    expect(sorted).toEqual([2, 0, 1, 3]);
  });

  it('saved filters persist rules/sortRules/crossFilter and keep legacy query shape intact', () => {
    const q: DatasetQuery = {
      search: '', sortColumn: null, sortDirection: 'asc', rangeStart: null, rangeEnd: null, dedupeColumn: null, skip: 0,
      rules: [{ id: 'r1', column: 1, op: 'contains', value: 'a' }], ruleCombine: 'OR',
      sortRules: [{ column: 0, direction: 'desc' }],
      crossFilter: { localColumn: 2, allowedValues: ['blue'], mode: 'in' },
    };
    saveDatasetFilter('multi', q);
    const loaded = loadSavedDatasetFilters().find((x) => x.name === 'multi')!;
    expect(loaded.query.rules?.length).toBe(1);
    expect(loaded.query.ruleCombine).toBe('OR');
    expect(loaded.query.sortRules?.[0]?.direction).toBe('desc');
    expect(loaded.query.crossFilter?.allowedValues).toEqual(['blue']);

    saveDatasetFilter('legacy', { search: 'x', sortColumn: null, sortDirection: 'asc', rangeStart: null, rangeEnd: null, dedupeColumn: null, skip: 0 });
    const legacy = loadSavedDatasetFilters().find((x) => x.name === 'legacy')!;
    expect(Object.keys(legacy.query).sort()).toEqual(['dedupeColumn', 'rangeEnd', 'rangeStart', 'search', 'skip', 'sortColumn', 'sortDirection']);
    deleteDatasetFilter('multi');
    expect(loadSavedDatasetFilters().some((x) => x.name === 'multi')).toBe(false);
  });

  it('filterDatasetIndicesByFormAnswers matches filterColumn fields and crossFilterAllowedValues gates external values', () => {
    const fields = [
      { id: 'fc1', type: 'select', variableId: 'v1', required: false, options: [], filterColumn: '颜色' },
      { id: 'fc2', type: 'text', variableId: 'v2', required: false, options: [], filterColumn: '0' },
    ] as unknown as PrintFormField[];
    const idx = filterDatasetIndicesByFormAnswers(rows, ['编号', '等级', '颜色'], fields, { fc1: 'blue' });
    expect(idx).toEqual([1, 2]);
    expect(filterDatasetIndicesByFormAnswers(rows, ['编号', '等级', '颜色'], fields, {}).length).toBe(4);

    const ext = [['blue', 'Y'], ['red', 'Y'], ['green', 'N']];
    expect(crossFilterAllowedValues(ext, 0).slice().sort()).toEqual(['blue', 'green', 'red']);
    expect(crossFilterAllowedValues(ext, 0, 1, 'Y').slice().sort()).toEqual(['blue', 'red']);
    expect(datasetColumnUniqueValues(rows, 2).slice().sort()).toEqual(['blue', 'green', 'red']);
  });
});
