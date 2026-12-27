import { afterEach, describe, expect, it } from 'vitest';
import {
  decodeHistoryBytes,
  historyFormatOf,
  loadPrintHistory,
  recordPrintJob,
  clearPrintHistory,
} from './reprintHistory';
import { bytesToBase64 } from './localBitmap';

afterEach(() => {
  clearPrintHistory();
  localStorage.clear();
});

describe('reprintHistory formats', () => {
  it('records a TSPL raw job with its exact bytes', () => {
    const bytes = new Uint8Array([0x53, 0x49, 0x5a, 0x45, 0x0a, 0x42, 0x49, 0x54, 0x4d, 0x41, 0x50, 0x00, 0xff]);
    const entry = recordPrintJob({
      title: 'TSPL 50×40 mm',
      printer: 'QR-588',
      kind: 'raw',
      payload: '',
      format: 'tspl',
      binaryBase64: bytesToBase64(bytes),
      channel: 'local',
    });
    expect(entry).not.toBeNull();
    expect(entry?.format).toBe('tspl');
    expect(entry?.totalBytes).toBe(bytes.length);
    expect(entry?.pages).toHaveLength(1);
    const stored = loadPrintHistory();
    expect(stored).toHaveLength(1);
    expect(historyFormatOf(stored[0]!)).toBe('tspl');
    expect(decodeHistoryBytes(stored[0]!)).toEqual(bytes);
  });

  it('records a GDI job with bitmap geometry and reprint metadata', () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const entry = recordPrintJob({
      title: 'GDI 100×60 mm',
      printer: 'Brother QL',
      kind: 'raw',
      payload: '',
      format: 'gdi',
      binaryBase64: bytesToBase64(bytes),
      bitmap: { width: 1200, height: 720, dpi: 300 },
      reprintOf: 'job-original',
      reprintReason: 'damaged label',
    });
    expect(entry?.bitmap).toEqual({ width: 1200, height: 720, dpi: 300 });
    expect(entry?.reprintOf).toBe('job-original');
    expect(entry?.reprintReason).toBe('damaged label');
    expect(entry?.pages[0]?.payload).toContain('1200x720@300dpi');
    expect(decodeHistoryBytes(entry!)).toEqual(bytes);
  });

  it('treats legacy zpl entries as zpl and still splits frames into pages', () => {
    const entry = recordPrintJob({
      title: 'legacy',
      printer: 'Zebra',
      kind: 'zpl',
      payload: '^XA^FD1^FS^XZ^XA^FD2^FS^XZ',
      channel: 'network',
      host: '10.0.0.5',
      port: 9100,
    });
    expect(entry?.format).toBeUndefined();
    expect(historyFormatOf(entry!)).toBe('zpl');
    expect(entry?.pages).toHaveLength(2);
    expect(decodeHistoryBytes(entry!)).toBeNull();
  });

  it('rejects an empty job and survives corrupted base64', () => {
    expect(recordPrintJob({ title: 'x', printer: 'p', kind: 'raw', payload: '' })).toBeNull();
    expect(decodeHistoryBytes({ binaryBase64: '***not-base64***' })).toBeNull();
  });
});