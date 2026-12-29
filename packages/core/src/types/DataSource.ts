import { z } from "zod";

/** Persisted pointer to a live database source; only the pointer rides the
 *  design file, rows are session-only. */
export const dbSourceRefSchema = z.object({
  kind: z.literal("db"),
  profileId: z.string(),
  /** Snapshot of the profile name for display when the profile is gone. */
  profileName: z.string(),
  table: z.string(),
  /** Hand-written SQL when the source was loaded in advanced SQL mode. */
  rawSql: z.string().optional(),
  /** What to do when the server is unreachable at fetch/print time:
   *  "cache" reuses the last successful query result, "abort" reports an error. */
  offlineFallback: z.enum(["cache", "abort"]).optional(),
  /** Re-query the database every time the print dialog opens instead of using
   *  the rows loaded when the document was opened (#242). */
  refreshBeforePrint: z.boolean().optional(),
});
export type DbSourceRef = z.infer<typeof dbSourceRefSchema>;

/** Persisted pointer to a CSV/Excel data source so a saved design can prompt
 *  for a fresh file of the same shape at print time (#239). File paths are
 *  machine-local and never persisted; the user picks the day's file. */
export const fileSourceRefSchema = z.object({
  kind: z.literal("file"),
  format: z.enum(["csv", "excel"]),
  filename: z.string(),
  /** Excel target saved with the design so a matching sheet/range is preselected. */
  sheet: z.string().optional(),
  range: z.string().optional(),
  regionName: z.string().optional(),
});
export type FileSourceRef = z.infer<typeof fileSourceRefSchema>;

export const dataSourceRefSchema = z.discriminatedUnion("kind", [dbSourceRefSchema, fileSourceRefSchema]);
export type DataSourceRef = DbSourceRef | FileSourceRef;

export interface CsvDatasetSource {
  kind: "csv";
  filename: string;
  /** All merged source filenames in pick order when more than one text file
   *  was imported together; omitted for a single file / pasted text. */
  files?: string[];
  importedAt: string;
  encoding: string;
  delimiter: string;
  rowCount: number;
}

/** Session metadata of a database fetch; extends the persisted pointer with
 *  facts that only exist once rows were actually pulled. */
export interface DbDatasetSource extends DbSourceRef {
  fetchedAt: string;
  /** True when the connector cut the result at its row cap. */
  truncated: boolean;
  rowCount: number;
}

/** Session metadata of an Excel worksheet import (file-based like CSV, but
 *  already tabular like a db fetch). */
export interface ExcelDatasetSource {
  kind: "excel";
  filename: string;
  sheet: string;
  /** Normalised A1 range when the dataset came from an Excel named range. */
  range?: string;
  /** The defined name the user picked, kept for display and traceability. */
  regionName?: string;
  importedAt: string;
  rowCount: number;
  truncated: boolean;
}

/** Session metadata of ^XF recall blocks folded out of an imported ZPL stream. */
export interface ZplDatasetSource {
  kind: "zpl";
  /** The stored format the rows recall. */
  formatPath: string;
  importedAt: string;
  rowCount: number;
}

/** Session metadata of a JSON/NDJSON document import (array of objects). */
export interface JsonDatasetSource {
  kind: "json";
  filename: string;
  importedAt: string;
  /** "json" for a single document, "ndjson" for line-delimited records. */
  format: "json" | "ndjson";
  rowCount: number;
}

/** Where loaded rows came from; discriminated on `kind` so UI can show
 *  source-specific affordances (re-import vs. re-fetch). */
export type DatasetSource = CsvDatasetSource | DbDatasetSource | ExcelDatasetSource | ZplDatasetSource | JsonDatasetSource;

/** headers+rows+source triple every dataset producer hands the store. */
export interface DatasetInput {
  headers: string[];
  rows: string[][];
  source: DatasetSource;
}

/** Display string for a db link, shared by loaded db sources and the
 *  design-file reconnect pointer (which has no session fetch metadata). */
export function dbRefDisplayName(ref: DbSourceRef): string {
  return ref.rawSql?.trim() ? `${ref.profileName} · SQL` : `${ref.profileName} · ${ref.table}`;
}

/** One display string per source for badges and confirm dialogs. */
export function datasetDisplayName(source: DatasetSource): string {
  switch (source.kind) {
    case "db":
      return dbRefDisplayName(source);
    case "excel":
      return source.regionName
        ? `${source.filename} · ${source.regionName}`
        : `${source.filename} · ${source.sheet}`;
    case "csv":
      return source.files && source.files.length > 1
        ? `${source.filename} +${source.files.length - 1}`
        : source.filename;
    case "json":
      return source.filename;
    case "zpl":
      return source.formatPath;
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}

/** Identity of the loaded data (unique per import/fetch); used as a remount
 *  key so draft state re-seeds when the rows are replaced. */
export function datasetTimestamp(source: DatasetSource): string {
  switch (source.kind) {
    case "db":
      return source.fetchedAt;
    case "excel":
    case "csv":
    case "json":
    case "zpl":
      return source.importedAt;
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}
