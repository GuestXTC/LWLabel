import { useEffect, useMemo, useRef, useState } from 'react';
import { DialogShell } from '../ui/DialogShell';
import { DialogHeader } from '../ui/DialogHeader';
import { inputCls } from '../Properties/styles';
import { useLabelStore, selectEditorFrozen } from '../../store/labelStore';
import { datasetBrowserStrings } from '../../locales/datasetBrowserStrings';
import { normalizeRowSelection, queryDatasetRows, type DatasetSortDirection } from '../../lib/datasetQuery';
import { datasetDisplayName } from '@lwlabel/core/types/DataSource';

const PAGE_SIZE = 50;

/** Modal for searching, sorting and selecting dataset rows. The selection
 *  controls which rows batch print/export emits; single-label previewing in
 *  the canvas keeps the full dataset. */
export function DatasetBrowserModal({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const q = datasetBrowserStrings(locale);
  const dataset = useLabelStore((s) => s.dataset);
  const storedSelection = useLabelStore((s) => s.datasetRowSelection);
  const setDatasetRowSelection = useLabelStore((s) => s.setDatasetRowSelection);
  const setActiveRow = useLabelStore((s) => s.setActiveRow);
  const editorFrozen = useLabelStore(selectEditorFrozen);

  const totalRows = dataset?.rows.length ?? 0;
  const [search, setSearch] = useState('');
  const [sortColumn, setSortColumn] = useState<number | null>(null);
  const [sortDirection, setSortDirection] = useState<DatasetSortDirection>('asc');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(() => {
    const initial = storedSelection ?? Array.from({ length: totalRows }, (_, index) => index);
    return new Set(initial);
  });

  const visible = useMemo(
    () =>
      queryDatasetRows(dataset?.rows ?? [], {
        search,
        sortColumn,
        sortDirection,
      }),
    [dataset?.rows, search, sortColumn, sortDirection],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const allVisibleSelected = visible.length > 0 && visible.every((index) => selected.has(index));
  const someVisibleSelected = visible.some((index) => selected.has(index));
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  if (!dataset) return null;

  const setQuery = (nextSearch: string, nextColumn: number | null, nextDirection: DatasetSortDirection) => {
    setSearch(nextSearch);
    setSortColumn(nextColumn);
    setSortDirection(nextDirection);
    setPage(0);
  };

  const toggleVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) for (const index of visible) next.delete(index);
      else for (const index of visible) next.add(index);
      return next;
    });
  };

  const toggleRow = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const apply = () => {
    if (selected.size === 0) return;
    setDatasetRowSelection(normalizeRowSelection([...selected], totalRows));
    onClose();
  };

  return (
    <DialogShell
      onClose={onClose}
      labelledBy="dataset-browser-title"
      describedBy="dataset-browser-subtitle"
      portal
      boxClassName="bg-surface border border-border rounded shadow-xl flex flex-col w-[900px] max-w-[96vw] h-[640px] max-h-[88vh]"
    >
      <DialogHeader
        titleId="dataset-browser-title"
        subtitleId="dataset-browser-subtitle"
        title={`${q.title} · ${datasetDisplayName(dataset.source)}`}
        subtitle={q.rowsFmt.replace('{shown}', String(visible.length)).replace('{total}', String(totalRows))}
        onClose={onClose}
        closeLabel={q.cancel}
      />

      <div className="px-4 py-3 border-b border-border flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setQuery(e.target.value, sortColumn, sortDirection)}
            placeholder={q.searchPlaceholder}
            aria-label={q.searchPlaceholder}
            className={`${inputCls} flex-1 min-w-0`}
          />
          <select
            aria-label={q.sortColumn}
            value={sortColumn === null ? '' : String(sortColumn)}
            onChange={(e) =>
              setQuery(search, e.target.value === '' ? null : Number(e.target.value), sortDirection)
            }
            className={`${inputCls} w-40 shrink-0`}
          >
            <option value="">{q.sortNone}</option>
            {dataset.headers.map((header, index) => (
              <option key={index} value={index}>
                {header || `#${index + 1}`}
              </option>
            ))}
          </select>
          <select
            aria-label={q.asc}
            value={sortDirection}
            onChange={(e) => setQuery(search, sortColumn, e.target.value as DatasetSortDirection)}
            disabled={sortColumn === null}
            className={`${inputCls} w-28 shrink-0 disabled:opacity-40`}
          >
            <option value="asc">{q.asc}</option>
            <option value="desc">{q.desc}</option>
          </select>
        </div>
        <p className="text-[10px] text-muted font-mono">{q.subsetHint}</p>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {visible.length === 0 ? (
          <p className="p-6 text-xs text-muted font-mono">{q.empty}</p>
        ) : (
          <table className="w-full border-collapse text-[11px] font-mono">
            <thead className="sticky top-0 z-10 bg-surface-2 border-b border-border text-muted">
              <tr>
                <th className="w-8 px-2 py-2 text-center">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={allVisibleSelected ? q.clearVisible : q.selectAllVisible}
                    title={allVisibleSelected ? q.clearVisible : q.selectAllVisible}
                    checked={allVisibleSelected}
                    onChange={toggleVisible}
                  />
                </th>
                <th className="w-16 px-2 py-2 text-right">#</th>
                {dataset.headers.map((header, index) => (
                  <th key={index} className="px-2 py-2 text-left font-medium truncate max-w-[220px]" title={header}>
                    {header || `#${index + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((rowIndex) => {
                const row = dataset.rows[rowIndex] ?? [];
                const isActive = rowIndex === dataset.activeRowIndex;
                return (
                  <tr
                    key={rowIndex}
                    className={`border-b border-border/60 hover:bg-surface-2/50 ${isActive ? 'bg-accent/5' : ''}`}
                  >
                    <td className="px-2 py-1 text-center">
                      <input
                        type="checkbox"
                        checked={selected.has(rowIndex)}
                        onChange={() => toggleRow(rowIndex)}
                        aria-label={`${q.preview} ${rowIndex + 1}`}
                      />
                    </td>
                    <td className="px-2 py-1 text-right text-muted whitespace-nowrap">
                      <button
                        type="button"
                        disabled={editorFrozen}
                        onClick={() => setActiveRow(rowIndex)}
                        title={q.preview}
                        className="inline-flex items-center gap-1 hover:text-text disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {rowIndex + 1}
                        {isActive && <span className="text-accent text-[9px]">{q.active}</span>}
                      </button>
                    </td>
                    {dataset.headers.map((_, columnIndex) => {
                      const cell = row[columnIndex] ?? '';
                      return (
                        <td
                          key={columnIndex}
                          className="px-2 py-1 max-w-[240px] truncate"
                          title={cell}
                        >
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <footer className="px-4 py-3 border-t border-border flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-mono text-text">
          {q.selectedFmt.replace('{n}', String(selected.size)).replace('{total}', String(totalRows))}
        </span>
        <span className="text-[11px] font-mono text-muted inline-flex items-center gap-1 ml-2">
          <button
            type="button"
            aria-label={q.prevPage}
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="px-1.5 py-0.5 rounded border border-border hover:bg-surface-2 disabled:opacity-30"
          >
            ‹
          </button>
          {q.pageFmt.replace('{page}', String(safePage + 1)).replace('{pages}', String(pageCount))}
          <button
            type="button"
            aria-label={q.nextPage}
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            className="px-1.5 py-0.5 rounded border border-border hover:bg-surface-2 disabled:opacity-30"
          >
            ›
          </button>
        </span>
        <div className="ml-auto flex items-center gap-2">
          {selected.size === 0 && (
            <span className="text-[10px] text-amber-400 font-mono">{q.selectAtLeastOne}</span>
          )}
          <button
            type="button"
            onClick={() => {
              setDatasetRowSelection(null);
              onClose();
            }}
            className="px-3 py-1.5 rounded text-xs font-mono border border-border text-text hover:bg-surface-2 transition-colors"
          >
            {q.resetAll}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs font-mono border border-border text-text hover:bg-surface-2 transition-colors"
          >
            {q.cancel}
          </button>
          <button
            type="button"
            onClick={apply}
            disabled={selected.size === 0}
            className="px-3 py-1.5 rounded text-xs font-mono bg-accent text-bg hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
          >
            {q.apply.replace('{n}', String(selected.size))}
          </button>
        </div>
      </footer>
    </DialogShell>
  );
}