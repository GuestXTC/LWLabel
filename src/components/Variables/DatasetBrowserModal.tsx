import { useEffect, useMemo, useRef, useState } from 'react';
import { DialogShell } from '../ui/DialogShell';
import { DialogHeader } from '../ui/DialogHeader';
import { inputCls } from '../Properties/styles';
import { useLabelStore, selectEditorFrozen } from '../../store/labelStore';
import { datasetBrowserStrings } from '../../locales/datasetBrowserStrings';
import {
  normalizeRowSelection,
  parseCopiesCell,
  queryDatasetRows,
  type DatasetQuery,
  type DatasetSortDirection,
} from '../../lib/datasetQuery';
import {
  deleteDatasetFilter,
  loadSavedDatasetFilters,
  saveDatasetFilter,
  type SavedDatasetFilter,
} from '../../lib/savedDatasetFilters';
import { datasetDisplayName } from '@lwlabel/core/types/DataSource';

const PAGE_SIZE = 50;

const parsePositiveInput = (text: string): number | null => {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number.parseInt(trimmed, 10);
  return Number.isFinite(value) && value > 0 ? value : null;
};

/** Modal for searching, filtering, sorting and selecting dataset rows. The
 *  selection controls which rows batch print/export emits; per-record copies
 *  may come from a numeric column. Single-label preview keeps the full dataset. */
export function DatasetBrowserModal({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const q = datasetBrowserStrings(locale);
  const dataset = useLabelStore((s) => s.dataset);
  const storedSelection = useLabelStore((s) => s.datasetRowSelection);
  const setDatasetRowSelection = useLabelStore((s) => s.setDatasetRowSelection);
  const storedCopiesColumn = useLabelStore((s) => s.datasetCopiesColumn);
  const storedCopiesMultiplier = useLabelStore((s) => s.datasetCopiesMultiplier);
  const setDatasetRowCopies = useLabelStore((s) => s.setDatasetRowCopies);
  const setActiveRow = useLabelStore((s) => s.setActiveRow);
  const editorFrozen = useLabelStore(selectEditorFrozen);

  const totalRows = dataset?.rows.length ?? 0;
  const [search, setSearch] = useState('');
  const [sortColumn, setSortColumn] = useState<number | null>(null);
  const [sortDirection, setSortDirection] = useState<DatasetSortDirection>('asc');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [skip, setSkip] = useState('');
  const [dedupeColumn, setDedupeColumn] = useState<number | null>(null);
  const [copiesColumn, setCopiesColumn] = useState<number | null>(storedCopiesColumn);
  const [copiesMultiplier, setCopiesMultiplier] = useState<number>(storedCopiesMultiplier ?? 1);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<SavedDatasetFilter[]>(() => loadSavedDatasetFilters());
  const [selectedFilter, setSelectedFilter] = useState('');
  const [filterName, setFilterName] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Set<number>>(() => {
    const initial = storedSelection ?? Array.from({ length: totalRows }, (_, index) => index);
    return new Set(initial);
  });

  const query = useMemo<DatasetQuery>(
    () => ({
      search,
      sortColumn,
      sortDirection,
      rangeStart: parsePositiveInput(rangeStart),
      rangeEnd: parsePositiveInput(rangeEnd),
      skip: parsePositiveInput(skip) ?? 0,
      dedupeColumn,
    }),
    [search, sortColumn, sortDirection, rangeStart, rangeEnd, skip, dedupeColumn],
  );

  const visible = useMemo(() => queryDatasetRows(dataset?.rows ?? [], query), [dataset?.rows, query]);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const allVisibleSelected = visible.length > 0 && visible.every((index) => selected.has(index));
  const someVisibleSelected = visible.some((index) => selected.has(index));
  const selectAllRef = useRef<HTMLInputElement>(null);

  const selectedTotalCopies = useMemo(() => {
    if (!dataset) return 0;
    let total = 0;
    for (const index of selected) {
      const base = copiesColumn === null ? 1 : parseCopiesCell(dataset.rows[index]?.[copiesColumn]);
      total += Math.min(999, base * copiesMultiplier);
    }
    return total;
  }, [dataset, selected, copiesColumn, copiesMultiplier]);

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

  const applyFilter = (name: string) => {
    setSelectedFilter(name);
    const preset = filters.find((entry) => entry.name === name);
    if (!preset) return;
    const f = preset.query;
    setSearch(f.search);
    setSortColumn(f.sortColumn);
    setSortDirection(f.sortDirection);
    setRangeStart(f.rangeStart ? String(f.rangeStart) : '');
    setRangeEnd(f.rangeEnd ? String(f.rangeEnd) : '');
    setSkip(f.skip ? String(f.skip) : '');
    setDedupeColumn(f.dedupeColumn ?? null);
    setPage(0);
    setNotice('');
  };

  const handleSaveFilter = () => {
    const name = filterName.trim();
    if (!name) return;
    const next = saveDatasetFilter(name, query);
    setFilters(next);
    setSelectedFilter(name);
    setNotice(q.filterSavedFmt.replace('{name}', name));
    setFilterName('');
  };

  const handleDeleteFilter = () => {
    if (!selectedFilter) return;
    const next = deleteDatasetFilter(selectedFilter);
    setFilters(next);
    setSelectedFilter('');
    setNotice('');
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
    const copies =
      copiesColumn === null
        ? null
        : dataset.rows.map((row) => parseCopiesCell(row[copiesColumn]));
    setDatasetRowCopies(copies, copiesColumn, copiesMultiplier);
    onClose();
  };

  return (
    <DialogShell
      onClose={onClose}
      labelledBy="dataset-browser-title"
      describedBy="dataset-browser-subtitle"
      portal
      boxClassName="bg-surface border border-border rounded shadow-xl flex flex-col w-[980px] max-w-[96vw] h-[720px] max-h-[90vh]"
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
            className={`${inputCls} w-36 shrink-0`}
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
            className={`${inputCls} w-24 shrink-0 disabled:opacity-40`}
          >
            <option value="asc">{q.asc}</option>
            <option value="desc">{q.desc}</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted">
          <span className="shrink-0">{q.rangeLabel}</span>
          <input
            type="number"
            min={1}
            max={totalRows}
            value={rangeStart}
            onChange={(e) => {
              setRangeStart(e.target.value);
              setPage(0);
            }}
            placeholder={q.rangeStart}
            aria-label={q.rangeStart}
            className={`${inputCls} w-24 shrink-0`}
          />
          <span>–</span>
          <input
            type="number"
            min={1}
            max={totalRows}
            value={rangeEnd}
            onChange={(e) => {
              setRangeEnd(e.target.value);
              setPage(0);
            }}
            placeholder={q.rangeEnd}
            aria-label={q.rangeEnd}
            className={`${inputCls} w-24 shrink-0`}
          />
          <span className="ml-2 shrink-0">{q.skipLabel}</span>
          <input
            type="number"
            min={0}
            value={skip}
            onChange={(e) => {
              setSkip(e.target.value);
              setPage(0);
            }}
            aria-label={q.skipLabel}
            className={`${inputCls} w-20 shrink-0`}
          />
          <span className="shrink-0">{q.skipUnit}</span>
          <select
            aria-label={q.dedupeColumn}
            value={dedupeColumn === null ? '' : String(dedupeColumn)}
            onChange={(e) => {
              setDedupeColumn(e.target.value === '' ? null : Number(e.target.value));
              setPage(0);
            }}
            className={`${inputCls} w-40 shrink-0`}
          >
            <option value="">{q.dedupeNone}</option>
            {dataset.headers.map((header, index) => (
              <option key={index} value={index}>
                {header || `#${index + 1}`}
              </option>
            ))}
          </select>
          <select
            aria-label={q.copiesColumn}
            value={copiesColumn === null ? '' : String(copiesColumn)}
            onChange={(e) => setCopiesColumn(e.target.value === '' ? null : Number(e.target.value))}
            className={`${inputCls} w-40 shrink-0`}
          >
            <option value="">{q.copiesNone}</option>
            {dataset.headers.map((header, index) => (
              <option key={index} value={index}>
                {header || `#${index + 1}`}
              </option>
            ))}
          </select>
          {copiesColumn !== null && (
            <label className="flex shrink-0 items-center gap-1" title={locale.startsWith('zh') ? '每份数再乘的倍数（1-999）' : 'Multiplier applied to each row copies (1-999)'}>
              <span>×</span>
              <input
                type="number"
                min={1}
                max={999}
                value={copiesMultiplier}
                aria-label={locale.startsWith('zh') ? '份数倍数' : 'Copies multiplier'}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setCopiesMultiplier(Number.isFinite(n) ? Math.min(999, Math.max(1, Math.trunc(n))) : 1);
                }}
                className={`${inputCls} w-16 shrink-0`}
              />
            </label>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted">
          <span className="shrink-0">{q.savedFilterLabel}</span>
          <select
            aria-label={q.savedFilterLabel}
            value={selectedFilter}
            onChange={(e) => applyFilter(e.target.value)}
            className={`${inputCls} w-44 shrink-0`}
          >
            <option value="">{q.savedFilterPlaceholder}</option>
            {filters.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {entry.name}
              </option>
            ))}
          </select>
          <input
            value={filterName}
            onChange={(e) => setFilterName(e.target.value)}
            placeholder={q.filterNamePlaceholder}
            aria-label={q.filterNamePlaceholder}
            maxLength={60}
            className={`${inputCls} w-40 shrink-0`}
          />
          <button
            type="button"
            disabled={!filterName.trim()}
            onClick={handleSaveFilter}
            className="px-2 py-1 rounded border border-border text-text hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {q.saveFilter}
          </button>
          <button
            type="button"
            disabled={!selectedFilter}
            onClick={handleDeleteFilter}
            className="px-2 py-1 rounded border border-border text-text hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {q.deleteFilter}
          </button>
          {notice && <span className="text-emerald-600">{notice}</span>}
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
                {copiesColumn !== null && (
                  <th className="w-14 px-2 py-2 text-right">{q.copiesHeader}</th>
                )}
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
                const baseCopies =
                  copiesColumn === null ? 1 : parseCopiesCell(row[copiesColumn]);
                const copies = Math.min(999, baseCopies * copiesMultiplier);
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
                    {copiesColumn !== null && (
                      <td className={`px-2 py-1 text-right ${copies > 1 ? 'text-accent font-medium' : 'text-muted'}`}>
                        {q.copiesFmt.replace('{n}', String(copies))}
                      </td>
                    )}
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
        <span className="text-[11px] font-mono text-muted">
          {q.totalCopiesFmt
            .replace('{n}', String(selected.size))
            .replace('{total}', String(selectedTotalCopies))}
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
              setDatasetRowCopies(null, null);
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