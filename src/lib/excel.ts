import type { DatasetInput } from '@lwlabel/core/types/DataSource';
import type { DbRows } from './db';

/** One picker entry of an Excel workbook: a tab or a user defined name. */
export interface ExcelRegion {
  name: string;
  kind: 'sheet' | 'named';
  /** Origin worksheet of a named range. */
  sheet?: string;
  /** Normalised A1 range of a named region, e.g. "A2:D20". */
  range?: string;
}

/** Native pick the excel_* commands require a path to come from, see scope::PathGrants.
 *  Null on cancel. */
export async function pickExcelFile(): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string | null>('pick_excel_file');
}

export async function excelListSheets(path: string): Promise<string[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('excel_list_sheets', { path });
}

/** Worksheets and user defined names in workbook order. */
export async function excelListRegions(path: string): Promise<ExcelRegion[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<ExcelRegion[]>('excel_list_regions', { path });
}

/** Fetch a worksheet (or an A1 sub-range of it) as the store's dataset shape,
 *  stamping the excel source. */
export async function excelFetchDataset(
  path: string,
  filename: string,
  sheet: string,
  options?: { range?: string; regionName?: string },
): Promise<DatasetInput> {
  const { invoke } = await import('@tauri-apps/api/core');
  const result = await invoke<DbRows>('excel_fetch', {
    path,
    sheet,
    range: options?.range ?? null,
  });
  return {
    headers: result.headers,
    rows: result.rows,
    source: {
      kind: 'excel',
      filename,
      sheet,
      ...(options?.range ? { range: options.range } : {}),
      ...(options?.regionName ? { regionName: options.regionName } : {}),
      importedAt: new Date().toISOString(),
      rowCount: result.rows.length,
      truncated: result.truncated,
    },
  };
}