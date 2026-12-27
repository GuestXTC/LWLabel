// Single source of truth for CSV ingestion; no direct papaparse imports elsewhere.
import Papa from "papaparse";
import { ok, err, type Result } from "@lwlabel/core/lib/result";
import type { CsvDatasetSource } from "@lwlabel/core/types/DataSource";

export interface CsvParseResult {
  /** Header names from the first row, in source order. */
  headers: string[];
  /** Ragged rows padded to headers.length so consumers can index without bounds-checks. */
  rows: string[][];
  source: CsvDatasetSource;
}

export type CsvParseError =
  | "read_failed"
  | "parse_failed"
  | "empty"
  | "no_headers";

export interface CsvParseOptions {
  /** Empty = PapaParse auto-detect. */
  delimiter?: string;
  /** Metadata only; actual decoding happens before parseCsvText. */
  encoding?: string;
  /** False = synthetic `Column N` names; default true. */
  hasHeaderRow?: boolean;
  /** Skip preamble rows (Excel exports). */
  skipRows?: number;
}

export async function parseCsvFile(
  file: File,
  options: CsvParseOptions = {},
): Promise<Result<CsvParseResult, CsvParseError>> {
  // Blob.text() over PapaParse streaming: jsdom lacks readAsText.
  let text: string;
  try {
    text = await file.text();
  } catch {
    return err("read_failed");
  }
  return parseCsvText(text, { ...options, filename: file.name });
}

export function parseCsvText(
  text: string,
  options: CsvParseOptions & { filename?: string } = {},
): Result<CsvParseResult, CsvParseError> {
  const skipRows = Math.max(0, options.skipRows ?? 0);
  const hasHeaderRow = options.hasHeaderRow !== false;
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: true,
    delimiter: options.delimiter ?? "",
  });
  const dataAll = result.data;
  if (dataAll.length === 0) return err("empty");
  const data = dataAll.slice(skipRows);
  if (data.length === 0) return err("empty");

  let headers: string[];
  let dataRows: string[][];
  if (hasHeaderRow) {
    headers = data[0] ?? [];
    if (headers.length === 0) return err("no_headers");
    dataRows = data.slice(1);
  } else {
    const width = data.reduce((max, r) => Math.max(max, r.length), 0);
    if (width === 0) return err("no_headers");
    headers = Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    dataRows = data;
  }
  // Pad ragged so by-index lookup never surfaces undefined.
  const rows = dataRows.map((row) => {
    if (row.length === headers.length) return row;
    if (row.length < headers.length) {
      return [...row, ...Array(headers.length - row.length).fill("")];
    }
    return row.slice(0, headers.length);
  });
  return ok({
    headers,
    rows,
    source: {
      kind: "csv",
      filename: options.filename ?? "(pasted)",
      importedAt: new Date().toISOString(),
      encoding: options.encoding ?? "utf-8",
      delimiter: options.delimiter || result.meta.delimiter || ",",
      rowCount: rows.length,
    },
  });
}

export interface CsvImportFile {
  filename: string;
  bytes: Uint8Array;
}

/**
 * Merge several parsed CSV/text files into one dataset by column name. Columns
 * keep first-seen order; a file missing a column gets empty cells, and a new
 * column in a later file is appended. Rows keep file order and row order.
 */
export function mergeCsvResults(parts: { filename: string; parsed: CsvParseResult }[]): Result<CsvParseResult, CsvParseError> {
  if (parts.length === 0) return err("empty");
  const first = parts[0];
  if (!first) return err("empty");
  if (parts.length === 1) return ok(first.parsed);

  const headers: string[] = [];
  for (const part of parts) {
    for (const header of part.parsed.headers) {
      if (!headers.includes(header)) headers.push(header);
    }
  }
  const rows: string[][] = [];
  for (const part of parts) {
    // Map each target header to the FIRST matching source column; duplicate
    // source header names cannot be distinguished reliably across files.
    const sourceIndex = new Map<string, number>();
    part.parsed.headers.forEach((header, index) => {
      if (!sourceIndex.has(header)) sourceIndex.set(header, index);
    });
    for (const row of part.parsed.rows) {
      rows.push(
        headers.map((header) => {
          const index = sourceIndex.get(header);
          return index === undefined ? "" : (row[index] ?? "");
        }),
      );
    }
  }
  const files = parts.map((part) => part.filename);
  const baseSource = first.parsed.source;
  return ok({
    headers,
    rows,
    source: {
      ...baseSource,
      filename: first.filename,
      files,
      rowCount: rows.length,
    },
  });
}

/** Decode and parse several picked text files with the same options, then union
 *  their columns. Throws only through Result for decode/parse failures. */
export function parseCsvFiles(
  files: readonly CsvImportFile[],
  options: CsvParseOptions = {},
): Result<CsvParseResult, CsvParseError> {
  if (files.length === 0) return err("empty");
  const parts: { filename: string; parsed: CsvParseResult }[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = new TextDecoder(options.encoding ?? "utf-8").decode(file.bytes);
    } catch {
      return err("read_failed");
    }
    const parsed = parseCsvText(text, { ...options, filename: file.filename });
    if (!parsed.ok) return parsed;
    parts.push({ filename: file.filename, parsed: parsed.value });
  }
  // Align parse-time metadata with what actually decoded (the UI passes the
  // persisted encoding; parseCsvText defaults to utf-8 when omitted).
  const merged = mergeCsvResults(parts);
  if (!merged.ok) return merged;
  return ok({ ...merged.value, source: { ...merged.value.source, encoding: options.encoding ?? "utf-8" } });
}

// Outside the store: the raw bytes (can't survive persist), re-decoded per
// chosen encoding by decodeImportedText / parseImportedCsv.
let lastImportedFiles: CsvImportFile[] = [];

export function rememberImport(bytes: Uint8Array): void {
  lastImportedFiles = [{ filename: "(pasted)", bytes }];
}

export function rememberImports(files: readonly CsvImportFile[]): void {
  lastImportedFiles = files.map((file) => ({ filename: file.filename, bytes: file.bytes }));
}

export function forgetImport(): void {
  lastImportedFiles = [];
}

export function getImportedBytes(): Uint8Array | null {
  return lastImportedFiles[0]?.bytes ?? null;
}

/** Invalid labels throw; modal validates via dropdown. First file only, kept
 *  for callers that only need raw text (mapping modal uses parseImportedCsv). */
export function decodeImportedText(encoding: string): string | null {
  const first = lastImportedFiles[0];
  if (!first) return null;
  return new TextDecoder(encoding).decode(first.bytes);
}

/** Re-decode and re-parse every remembered file with the mapping draft's
 *  current options, preserving multi-file column union. */
export function parseImportedCsv(options: CsvParseOptions = {}): Result<CsvParseResult, CsvParseError> | null {
  if (lastImportedFiles.length === 0) return null;
  return parseCsvFiles(lastImportedFiles, options);
}

export const csvParseErrors: Record<CsvParseError, string> = {
  read_failed: "Could not read the file.",
  parse_failed: "Could not parse the CSV. Check delimiter and encoding.",
  empty: "The file appears to be empty.",
  no_headers: "First row is empty; CSV needs a header row.",
};
