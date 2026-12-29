import { useState } from 'react';
import { ArrowUpTrayIcon, TableCellsIcon } from '@heroicons/react/16/solid';
import { useLabelStore } from '../../store/labelStore';
import { formatTemplate } from '../../lib/formatTemplate';
import { pickFilesBytes, CSV_FILTER, basename } from '../../lib/fileDialogs';
import { parseCsvFiles, csvParseErrors } from '../../lib/csvImport';
import { pickExcelFile, excelListRegions, excelListSheets, excelFetchDataset, type ExcelRegion } from '../../lib/excel';
import { runtimeFileStrings } from '../../locales/runtimeFileStrings';
import { isMappingCompatibleWith } from '@lwlabel/core/types/Variable';
import { datasetDisplayName, type DatasetInput, type FileSourceRef } from '@lwlabel/core/types/DataSource';

interface Props {
  sourceRef: FileSourceRef;
  onConfirmed: () => void;
}

const regionKey = (r: ExcelRegion): string => (r.kind === 'named' ? `named:${r.name}` : `sheet:${r.name}`);
const regionLabel = (r: ExcelRegion): string => (r.kind === 'named' ? `${r.name} (${r.sheet ?? ''})` : r.name);

function preferredRegion(sourceRef: FileSourceRef, regions: ExcelRegion[]): ExcelRegion | null {
  if (regions.length === 0) return null;
  if (sourceRef.regionName) {
    const named = regions.find((r) => r.kind === 'named' && r.name === sourceRef.regionName);
    if (named) return named;
  }
  if (sourceRef.sheet && sourceRef.range) {
    const ranged = regions.find((r) => r.kind === 'sheet' && r.name === sourceRef.sheet);
    if (ranged) return ranged;
  }
  if (sourceRef.sheet) {
    const sheet = regions.find((r) => r.kind === 'sheet' && r.name === sourceRef.sheet);
    if (sheet) return sheet;
  }
  return regions.find((r) => r.kind === 'sheet') ?? regions[0] ?? null;
}

/** #239: before printing a label whose saved data source was CSV/Excel, let the
 *  operator pick today's file (and worksheet/named range for Excel). The saved
 *  column mapping is kept; incompatible files are rejected instead of silently
 *  printing the wrong columns. */
export function RuntimeDataFileStep({ sourceRef, onConfirmed }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const fs = runtimeFileStrings(locale);
  const dataset = useLabelStore((s) => s.dataset);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const loadDataset = useLabelStore((s) => s.loadDataset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [excel, setExcel] = useState<{
    path: string;
    filename: string;
    regions: ExcelRegion[];
    selectedKey: string;
  } | null>(null);

  const fail = (e: unknown) => setError(formatTemplate(fs.readFailed, { error: String(e) }));

  const accept = (input: DatasetInput): boolean => {
    if (columnMapping && !isMappingCompatibleWith(columnMapping, input.headers)) {
      setError(fs.headerMismatch);
      return false;
    }
    loadDataset(input);
    useLabelStore.getState().clearUserError();
    onConfirmed();
    return true;
  };

  const pickCsv = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const picked = await pickFilesBytes(CSV_FILTER);
      if (picked && picked.length > 0) {
        const opts = columnMapping?.parseOptions;
        const result = parseCsvFiles(
          picked.map((f) => ({ filename: f.name, bytes: f.bytes })),
          {
            delimiter: opts?.delimiter,
            hasHeaderRow: opts?.hasHeaderRow,
            skipRows: opts?.skipRows,
            encoding: opts?.encoding ?? 'utf-8',
          },
        );
        if (!result.ok) {
          setError(csvParseErrors[result.error]);
        } else {
          accept(result.value);
        }
      }
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const listRegions = async (path: string): Promise<ExcelRegion[]> => {
    try {
      return await excelListRegions(path);
    } catch {
      const sheets = await excelListSheets(path);
      return sheets.map((name) => ({ name, kind: 'sheet' as const }));
    }
  };

  const pickExcel = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const path = await pickExcelFile();
      if (path) {
        const regions = await listRegions(path);
        const preferred = preferredRegion(sourceRef, regions);
        const first = regions[0];
        if (regions.length === 0 || !preferred || !first) {
          setError(fs.noSheet);
        } else {
          setExcel({
            path,
            filename: basename(path),
            regions,
            selectedKey: regionKey(preferred),
          });
        }
      }
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const loadExcel = async () => {
    if (!excel || busy) return;
    const region = excel.regions.find((r) => regionKey(r) === excel.selectedKey);
    if (!region) return;
    setBusy(true);
    setError(null);
    try {
      const input = await excelFetchDataset(
        excel.path,
        excel.filename,
        region.kind === 'named' ? region.sheet ?? region.name : region.name,
        { range: region.range, regionName: region.kind === 'named' ? region.name : undefined },
      );
      accept(input);
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const currentName = dataset ? datasetDisplayName(dataset.source) : sourceRef.filename;

  return (
    <div className="flex flex-col gap-3 p-5 overflow-y-auto font-mono text-xs">
      <div className="flex items-center gap-2">
        <TableCellsIcon className="w-4 h-4 text-accent" />
        <span className="text-sm font-semibold text-text">{fs.title}</span>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">{fs.desc}</p>
      <div className="rounded border border-border bg-surface-2/40 px-3 py-2 text-[11px]">
        <span className="text-muted">{fs.current}: </span>
        <span className="text-text break-all">{currentName}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void (sourceRef.format === 'excel' ? pickExcel() : pickCsv())}
          className="inline-flex items-center gap-1.5 rounded bg-accent px-3 py-1.5 text-[11px] text-bg hover:opacity-90 disabled:opacity-40"
        >
          <ArrowUpTrayIcon className="w-3.5 h-3.5" />
          {busy ? fs.loading : fs.pick}
        </button>
        <button
          type="button"
          disabled={busy || !dataset}
          onClick={onConfirmed}
          className="rounded border border-border px-3 py-1.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {fs.useCurrent}
        </button>
      </div>

      {excel && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-muted">{fs.sheet}</span>
            <select
              className="rounded border border-border bg-surface px-2 py-1 text-[11px] text-text outline-none focus:border-accent"
              value={excel.selectedKey}
              onChange={(e) => setExcel({ ...excel, selectedKey: e.target.value })}
            >
              {excel.regions.map((r) => (
                <option key={regionKey(r)} value={regionKey(r)}>
                  {regionLabel(r)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadExcel()}
            className="rounded bg-accent px-3 py-1.5 text-[11px] text-bg hover:opacity-90 disabled:opacity-40"
          >
            {fs.load}
          </button>
        </div>
      )}

      {error !== null && (
        <p className="rounded border border-amber-500/40 bg-amber-500/5 px-2 py-1.5 text-[10px] leading-snug text-amber-400 break-words">
          {error}
        </p>
      )}
    </div>
  );
}