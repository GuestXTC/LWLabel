import { parseCsvText } from "./csv.js";

export interface BatchData {
  headers: string[];
  rows: string[][];
}

export type BatchDataResult = { ok: true; value: BatchData } | { ok: false; error: string };

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function fromObjects(items: Record<string, unknown>[]): BatchDataResult {
  const headers: string[] = [];
  for (const item of items) {
    for (const key of Object.keys(item)) if (!headers.includes(key)) headers.push(key);
  }
  if (headers.length === 0) return { ok: false, error: "JSON batch has no columns" };
  const rows = items.map((item) => headers.map((header) => cellText(item[header])));
  return { ok: true, value: { headers, rows } };
}

/** Accept a CSV file, a JSON row array, or `{ headers, rows }` from `--data`
 *  and hot-folder sidecars. */
export function parseBatchData(filename: string, text: string): BatchDataResult {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".tsv")) return parseCsvText(text);
  if (!lower.endsWith(".json")) return { ok: false, error: "batch data must be .csv or .json" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "batch JSON is not valid JSON" };
  }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return { ok: false, error: "JSON batch has no rows" };
    if (!parsed.every((item): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item))) {
      return { ok: false, error: "JSON batch array must contain objects" };
    }
    return fromObjects(parsed);
  }
  if (parsed && typeof parsed === "object") {
    const shape = parsed as { headers?: unknown; rows?: unknown };
    if (Array.isArray(shape.headers) && Array.isArray(shape.rows)) {
      const headers = shape.headers.map(cellText);
      if (headers.length === 0) return { ok: false, error: "JSON batch has no headers" };
      const rows: string[][] = [];
      for (const entry of shape.rows) {
        if (!Array.isArray(entry)) return { ok: false, error: "JSON batch rows must be arrays" };
        const row = entry.map(cellText);
        if (row.length < headers.length) row.push(...Array<string>(headers.length - row.length).fill(""));
        rows.push(row.slice(0, headers.length));
      }
      return { ok: true, value: { headers, rows } };
    }
  }
  return { ok: false, error: "JSON batch must be an array of objects or { headers, rows }" };
}