import { describe, expect, it } from 'vitest';
import { cellToString, parseJsonDataset, parseNdjsonDataset } from './jsonDataset';
import type { Result } from './result';

const expectError = (r: Result<unknown, string>): string => {
  expect(r.ok).toBe(false);
  return r.ok ? '' : r.error;
};

describe('cellToString', () => {
  it('coerces scalars and flattens objects', () => {
    expect(cellToString(null)).toBe('');
    expect(cellToString(undefined)).toBe('');
    expect(cellToString(42)).toBe('42');
    expect(cellToString(true)).toBe('true');
    expect(cellToString({ a: 1 })).toBe('{"a":1}');
  });
});

describe('parseJsonDataset', () => {
  it('parses an array of objects into headers and rows', () => {
    const r = parseJsonDataset(JSON.stringify([
      { sku: 'A', qty: 1 },
      { sku: 'B', qty: 2 },
    ]), 'data.json', '2026-01-01T00:00:00.000Z');
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('expected ok');
    expect(r.value.headers).toEqual(['sku', 'qty']);
    expect(r.value.rows).toEqual([['A', '1'], ['B', '2']]);
    expect(r.value.source).toMatchObject({ kind: 'json', format: 'json', rowCount: 2, filename: 'data.json' });
  });

  it('unions headers across records, filling missing cells', () => {
    const r = parseJsonDataset(JSON.stringify([{ a: 1 }, { b: 2 }]));
    if (!r.ok) throw new Error('expected ok');
    expect(r.value.headers).toEqual(['a', 'b']);
    expect(r.value.rows).toEqual([['1', ''], ['', '2']]);
  });

  it('accepts an object wrapping a record array', () => {
    const r = parseJsonDataset(JSON.stringify({ items: [{ a: 1 }] }));
    expect(r.ok).toBe(true);
  });

  it('rejects malformed JSON and non-array documents', () => {
    expect(expectError(parseJsonDataset('{bad'))).toBe('parse_failed');
    expect(expectError(parseJsonDataset('"hello"'))).toBe('not_array');
    expect(expectError(parseJsonDataset('[]'))).toBe('empty');
    expect(expectError(parseJsonDataset('[1,2]'))).toBe('not_object');
  });
});

describe('parseNdjsonDataset', () => {
  it('parses one object per non-empty line', () => {
    const text = '{"a":1}\n\n{"a":2}\n';
    const r = parseNdjsonDataset(text);
    if (!r.ok) throw new Error('expected ok');
    expect(r.value.rows).toHaveLength(2);
    expect(r.value.source.kind === 'json' && r.value.source.format).toBe('ndjson');
  });

  it('fails on a bad line', () => {
    expect(expectError(parseNdjsonDataset('{"a":1}\n{oops'))).toBe('parse_failed');
    expect(expectError(parseNdjsonDataset(''))).toBe('empty');
  });
});
