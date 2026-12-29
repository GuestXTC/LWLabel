import { beforeEach, describe, expect, it } from 'vitest';
import { dbCacheKey, readDbCache, writeDbCache } from './dbCache';

describe('db offline cache', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips the last successful result per profile/table/SQL', () => {
    const ref = { profileId: 'p1', table: 'items', rawSql: 'SELECT sku FROM items' };
    expect(readDbCache(ref)).toBeNull();
    writeDbCache(ref, { headers: ['sku'], rows: [['A-1'], ['B-2']], truncated: false });
    expect(readDbCache(ref)).toMatchObject({ headers: ['sku'], rows: [['A-1'], ['B-2']], truncated: false });
    // A different statement under the same profile/table must not read the old rows.
    expect(readDbCache({ ...ref, rawSql: 'SELECT sku FROM items WHERE qty > 0' })).toBeNull();
    expect(dbCacheKey(ref)).not.toBe(dbCacheKey({ ...ref, profileId: 'p2' }));
  });

  it('rejects corrupt cache entries instead of throwing', () => {
    const ref = { profileId: 'p1', table: 'items' };
    localStorage.setItem(dbCacheKey(ref), '{"headers":"oops"}');
    expect(readDbCache(ref)).toBeNull();
    localStorage.setItem(dbCacheKey(ref), 'not json');
    expect(readDbCache(ref)).toBeNull();
  });
});