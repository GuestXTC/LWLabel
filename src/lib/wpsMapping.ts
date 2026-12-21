import { parseDesignFile } from "@lwlabel/core/lib/designFile";
import { isExpressionVariable, type Variable } from "@lwlabel/core/types/Variable";

/**
 * Pure helpers behind the WPS bridge: turning a sheet selection (first row =
 * headers) into LWLabel dataset rows, matching dataset columns to template
 * variables, and summarising a `.lw` template for the add-in's picker.
 */

export interface WpsTemplateVariable {
  id: string;
  name: string;
  defaultValue: string;
}

export interface WpsTemplateSummary {
  path: string;
  name: string;
  folder: string;
  widthMm: number | null;
  heightMm: number | null;
  dpi: number | null;
  modifiedMs: number | null;
  variables: WpsTemplateVariable[];
  /** Present when the file is not a valid LWLabel design. */
  error?: string;
}

/** One cell as text. Numbers keep their JS spelling; null/undefined become "". */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/** Trims a header cell, turns a blank one into `列N`, and keeps names unique. */
export function headerName(raw: unknown, index: number, used: Set<string>): string {
  const cleaned = cellText(raw).replace(/\s+/g, " ").trim();
  const base = cleaned || `列${index + 1}`;
  let name = base;
  let n = 2;
  while (used.has(name)) {
    name = `${base}_${n}`;
    n += 1;
  }
  used.add(name);
  return name;
}

/**
 * Normalises the selection matrix read from WPS: unique headers, rows padded
 * or trimmed to the header count, every cell as text, and rows whose cells are
 * all blank dropped (selecting a whole block often drags trailing empty rows).
 */
export function normalizeWpsTable(columns: readonly unknown[], rows: readonly (readonly unknown[])[]): {
  headers: string[];
  rows: string[][];
  skipped: number;
} {
  // The header row fixes the column count; a wider data row is trimmed to it.
  // Only when no header row was read does the widest row decide the width.
  let width = columns.length;
  if (width === 0) for (const row of rows) if (row.length > width) width = row.length;
  const used = new Set<string>();
  const headers: string[] = [];
  for (let i = 0; i < width; i += 1) headers.push(headerName(columns[i], i, used));
  const out: string[][] = [];
  let skipped = 0;
  for (const row of rows) {
    const cells: string[] = [];
    for (let i = 0; i < width; i += 1) cells.push(cellText(row[i]));
    if (cells.every((cell) => cell.trim() === "")) {
      skipped += 1;
      continue;
    }
    out.push(cells);
  }
  return { headers, rows: out, skipped };
}

/** Case/width/space-insensitive key used to match a header with a variable name. */
export function matchKey(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000_\-·.()（）]+/g, "");
}

/**
 * Variable → header bindings. Explicit overrides (keyed by variable id or name)
 * win; otherwise a header whose text matches the variable name exactly, or
 * after {@link matchKey} normalisation, is bound. Expression (formula)
 * variables are never bound — they compute their own value.
 */
export function autoBindings(
  variables: readonly Variable[],
  headers: readonly string[],
  overrides?: Readonly<Record<string, string>> | null,
): Record<string, string> {
  const headerSet = new Set(headers);
  const byKey = new Map<string, string>();
  for (const header of headers) {
    const key = matchKey(header);
    if (key && !byKey.has(key)) byKey.set(key, header);
  }
  const resolve = (wanted: string | undefined): string | undefined => {
    if (!wanted) return undefined;
    if (headerSet.has(wanted)) return wanted;
    return byKey.get(matchKey(wanted));
  };
  const bindings: Record<string, string> = {};
  for (const variable of variables) {
    if (isExpressionVariable(variable)) continue;
    const chosen =
      resolve(overrides?.[variable.id]) ??
      resolve(overrides?.[variable.name]) ??
      resolve(variable.name) ??
      byKey.get(matchKey(variable.name));
    if (chosen) bindings[variable.id] = chosen;
  }
  return bindings;
}

function folderOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash <= 0 ? "/" : `/${path.slice(0, slash)}`;
}

function displayNameOf(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  return file.replace(/\.(lw|json)$/i, "") || file;
}

/** Summary of one local template file for the add-in picker. */
export function templateSummary(path: string, text: string, modifiedMs: number | null): WpsTemplateSummary {
  const base: WpsTemplateSummary = {
    path,
    name: displayNameOf(path),
    folder: folderOf(path),
    widthMm: null,
    heightMm: null,
    dpi: null,
    modifiedMs,
    variables: [],
  };
  const parsed = parseDesignFile(text);
  if (!parsed.ok) return { ...base, error: parsed.error };
  const { label, variables } = parsed.value;
  return {
    ...base,
    widthMm: label.widthMm ?? null,
    heightMm: label.heightMm ?? null,
    dpi: typeof label.dpmm === "number" ? Math.round(label.dpmm * 25.4) : null,
    variables: variables
      .filter((v) => !isExpressionVariable(v))
      .map((v) => ({ id: v.id, name: v.name, defaultValue: v.defaultValue ?? "" })),
  };
}