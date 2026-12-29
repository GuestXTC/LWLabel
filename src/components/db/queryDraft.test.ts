import { describe, expect, it } from 'vitest';
import { EMPTY_QUERY, queryOf, type QueryDraft } from './queryDraft';

const draft = (patch: Partial<QueryDraft>): QueryDraft => ({ ...EMPTY_QUERY, ...patch });

describe('queryOf', () => {
  it('returns undefined when nothing is filled', () => {
    expect(queryOf(EMPTY_QUERY)).toBeUndefined();
    expect(queryOf(draft({ orderBy: '   ', filters: [{ column: 'sku', op: 'eq', value: '' }] }))).toBeUndefined();
  });

  it('keeps only complete filter rows and trims the order column', () => {
    expect(
      queryOf(
        draft({
          filters: [
            { column: 'sku', op: 'contains', value: 'A-' },
            { column: '  ', op: 'eq', value: 'x' },
            { column: 'qty', op: 'eq', value: '' },
          ],
          orderBy: ' sku ',
        }),
      ),
    ).toEqual({
      filters: [{ column: 'sku', op: 'contains', value: 'A-' }],
      orderBy: 'sku',
      descending: false,
    });
  });

  it('passes a numeric limit and drops a non-numeric one', () => {
    expect(queryOf(draft({ limit: '50' }))).toEqual({ descending: false, limit: 50 });
    expect(queryOf(draft({ limit: 'abc' }))).toBeUndefined();
  });

  it('carries the descending flag through', () => {
    expect(queryOf(draft({ orderBy: 'qty', descending: true }))).toEqual({ orderBy: 'qty', descending: true });
  });

  it('maps raw SQL mode to a rawSql query and drops visual filters', () => {
    expect(
      queryOf(
        draft({
          rawMode: true,
          rawSql: '  SELECT sku FROM items  ',
          limit: '10',
          orderBy: 'sku',
          filters: [{ column: 'qty', op: 'eq', value: '1' }],
        }),
      ),
    ).toEqual({ rawSql: 'SELECT sku FROM items', limit: 10 });
  });

  it('returns undefined when raw mode has no statement', () => {
    expect(queryOf(draft({ rawMode: true, rawSql: '   ' }))).toBeUndefined();
  });
});
