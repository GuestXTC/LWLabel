// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLabelStore } from '../store/labelStore';

const fetchMock = vi.fn();
vi.mock('../lib/excel', () => ({
  pickExcelFile: vi.fn(async () => '/data/sales.xlsx'),
  excelListRegions: vi.fn(async () => [
    { name: 'Sheet1', kind: 'sheet' },
    { name: 'OrderRows', kind: 'named', sheet: 'Sheet1', range: 'A2:D20' },
  ]),
  excelListSheets: vi.fn(async () => ['Sheet1']),
  excelFetchDataset: fetchMock,
}));

const { useExcelImportActions } = await import('./useExcelImportActions');

afterEach(() => {
  fetchMock.mockReset();
  useLabelStore.setState({ dataset: null, variables: [], columnMapping: null } as never);
});

describe('Excel named ranges', () => {
  it('lists tabs and named ranges together and loads a named range with its origin sheet', async () => {
    fetchMock.mockImplementation(async (_path, filename, sheet, options) => ({
      headers: ['sku', 'price'],
      rows: [['A1', '9.99']],
      source: {
        kind: 'excel',
        filename,
        sheet,
        range: options?.range,
        regionName: options?.regionName,
        importedAt: '2026-01-01T00:00:00Z',
        rowCount: 1,
        truncated: false,
      },
    }));
    const { result } = renderHook(() => useExcelImportActions());
    act(() => result.current.openExcelPicker());
    await waitFor(() => expect(result.current.pendingExcel?.regions).toHaveLength(2));
    expect(result.current.pendingExcel?.sheets).toEqual(['Sheet1']);

    const named = result.current.pendingExcel?.regions.find((r) => r.kind === 'named');
    expect(named).toEqual({ name: 'OrderRows', kind: 'named', sheet: 'Sheet1', range: 'A2:D20' });
    if (!named) throw new Error('named range missing');
    await act(async () => {
      expect(await result.current.loadRegion(named)).toBe(true);
    });
    expect(fetchMock).toHaveBeenCalledWith('/data/sales.xlsx', 'sales.xlsx', 'Sheet1', {
      range: 'A2:D20',
      regionName: 'OrderRows',
    });
    const loaded = useLabelStore.getState().dataset;
    expect(loaded?.source).toMatchObject({
      kind: 'excel',
      sheet: 'Sheet1',
      range: 'A2:D20',
      regionName: 'OrderRows',
    });
  });
});