// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLabelStore } from '../store/labelStore';
import { writeDbCache } from '../lib/dbCache';

const fetchMock = vi.fn();
vi.mock('../lib/db', () => ({
  dbFetchDataset: fetchMock,
  awaitCredWrites: vi.fn(async () => undefined),
}));

const { useDbConnectActions } = await import('./useDbConnectActions');

const profile = { id: 'p1', name: 'Prod', driver: 'postgres' } as never;

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  useLabelStore.setState({
    dataset: null,
    dataSourceRef: null,
    columnMapping: null,
    pendingDatasetReplace: null,
    userError: null,
  } as never);
});

afterEach(() => {
  useLabelStore.getState().clearUserError();
});

describe('db offline fallback policy (#241)', () => {
  it('falls back to the last successful rows when the link is set to cache and the query fails', async () => {
    useLabelStore.setState({
      dataSourceRef: { kind: 'db', profileId: 'p1', profileName: 'Prod', table: 'items', offlineFallback: 'cache' },
    } as never);
    writeDbCache(
      { profileId: 'p1', table: 'items' },
      { headers: ['sku', 'qty'], rows: [['A-1', '3']], truncated: false },
    );
    fetchMock.mockRejectedValueOnce(new Error('connection refused'));

    const { result } = renderHook(() => useDbConnectActions());
    let ok = false;
    await act(async () => {
      ok = await result.current.loadFromDb(profile, 'items');
    });

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(profile, 'items', undefined);
    const ds = useLabelStore.getState().dataset;
    expect(ds?.rows).toEqual([['A-1', '3']]);
    expect(ds?.source.kind === 'db' && ds.source.offlineFallback).toBe('cache');
    expect(useLabelStore.getState().pendingDatasetReplace).toBeNull();
    expect(useLabelStore.getState().userError).toBeNull();
  });

  it('aborts with the fetch error when the link keeps the default policy', async () => {
    useLabelStore.setState({
      dataSourceRef: { kind: 'db', profileId: 'p1', profileName: 'Prod', table: 'items' },
    } as never);
    writeDbCache(
      { profileId: 'p1', table: 'items' },
      { headers: ['sku'], rows: [['A-1']], truncated: false },
    );
    fetchMock.mockRejectedValueOnce(new Error('connection refused'));

    const { result } = renderHook(() => useDbConnectActions());
    let ok = true;
    await act(async () => {
      ok = await result.current.loadFromDb(profile, 'items');
    });

    expect(ok).toBe(false);
    expect(useLabelStore.getState().dataset).toBeNull();
    expect(useLabelStore.getState().userError).not.toBeNull();
  });
});