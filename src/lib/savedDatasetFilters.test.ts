import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteDatasetFilter,
  loadSavedDatasetFilters,
  saveDatasetFilter,
} from './savedDatasetFilters';
import type { DatasetQuery } from './datasetQuery';

const base: DatasetQuery = {
  search: 'sku',
  sortColumn: 1,
  sortDirection: 'desc',
  rangeStart: 2,
  rangeEnd: 10,
  skip: 3,
  dedupeColumn: 0,
};

beforeEach(() => {
  localStorage.clear();
});

describe('saved dataset filters', () => {
  it('saves, replaces and deletes named views', () => {
    saveDatasetFilter(' daily ', base);
    expect(loadSavedDatasetFilters()).toEqual([{ name: 'daily', query: base }]);

    const updated: DatasetQuery = { ...base, skip: 0, rangeEnd: 6 };
    const list = saveDatasetFilter('daily', updated);
    expect(list).toEqual([{ name: 'daily', query: updated }]);
    expect(loadSavedDatasetFilters()).toEqual([{ name: 'daily', query: updated }]);

    saveDatasetFilter('second', { ...base, search: '' });
    expect(deleteDatasetFilter('daily')).toEqual([
      { name: 'second', query: { ...base, search: '' } },
    ]);
  });

  it('ignores blank names and corrupt payloads', () => {
    expect(saveDatasetFilter('   ', base)).toEqual([]);
    localStorage.setItem('lwlabel.dataset.filters.v1', '{not json');
    expect(loadSavedDatasetFilters()).toEqual([]);
    localStorage.setItem(
      'lwlabel.dataset.filters.v1',
      JSON.stringify([
        { name: 'ok', query: { search: 'x', sortColumn: 'bad', sortDirection: 'desc', skip: -4 } },
        { name: '', query: base },
        null,
      ]),
    );
    expect(loadSavedDatasetFilters()).toEqual([
      {
        name: 'ok',
        query: {
          search: 'x',
          sortColumn: null,
          sortDirection: 'desc',
          rangeStart: null,
          rangeEnd: null,
          skip: 0,
          dedupeColumn: null,
        },
      },
    ]);
  });
});