/**
 * Pure JSON / NDJSON dataset parser. Produces the same headers + rows + source
 * triple as the CSV and Excel paths so the store treats every source uniformly.
 * No DOM; errors are returned rather than thrown so a bad upload is recoverable.
 */
import { ok, err, type Result } from './result';
import type { DatasetInput, JsonDatasetSource } from '../types/DataSource';

export type JsonDatasetError = 'parse_failed' | 'not_array' | 'empty' | 'not_object';

/** Coerces a scalar cell to the string every downstream path expects.
 *  Objects/arrays become compact JSON; null/undefined become empty. */
export function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Extracts the record array from a parsed document: a top-level array, or an
 *  object whose first array-of-objects value is the record set. */
function recordArray(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    for (const value of Object.values(json as Record<string, unknown>)) {
      if (Array.isArray(value) && value.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
        return value;
      }
    }
  }
  return null;
}

function build(records: unknown[], source: JsonDatasetSource): Result<DatasetInput, JsonDatasetError> {
  if (records.length === 0) return err('empty');
  if (records.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) return err('not_object');

  // Headers in first-seen order across every record (later records may add keys).
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(record as Record<string, unknown>)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  if (headers.length === 0) return err('empty');

  const rows = records.map((record) => {
    const r = record as Record<string, unknown>;
    return headers.map((h) => cellToString(r[h]));
  });

  return ok({ headers, rows, source: { ...source, rowCount: rows.length } });
}

/** Parses a single JSON document (array of objects, or an object wrapping one). */
export function parseJsonDataset(
  text: string,
  filename = "(pasted)",
  importedAt = new Date().toISOString(),
): Result<DatasetInput, JsonDatasetError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err('parse_failed');
  }
  const records = recordArray(json);
  if (!records) return err('not_array');
  return build(records, { kind: 'json', filename, importedAt, format: 'json', rowCount: 0 });
}

/** Parses newline-delimited JSON: one object per non-empty line. */
export function parseNdjsonDataset(
  text: string,
  filename = "(pasted)",
  importedAt = new Date().toISOString(),
): Result<DatasetInput, JsonDatasetError> {
  const records: unknown[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      records.push(JSON.parse(trimmed));
    } catch {
      return err('parse_failed');
    }
  }
  if (records.length === 0) return err('empty');
  return build(records, { kind: 'json', filename, importedAt, format: 'ndjson', rowCount: 0 });
}
