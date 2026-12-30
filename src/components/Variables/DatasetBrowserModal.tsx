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
  type DatasetFilterOp,
  type DatasetFilterRule,
  crossFilterAllowedValues,
} from '../../lib/datasetQuery';
import { parseCsvFile } from '../../lib/csvImport';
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
  const [rules, setRules] = useState<DatasetFilterRule[]>([]);
  const [ruleCombine, setRuleCombine] = useState<'AND' | 'OR'>('AND');
  const [sortRules, setSortRules] = useState<{ column: number; direction: DatasetSortDirection }[]>([]);
  const [hiddenColumns, setHiddenColumns] = useState<Set<number>>(() => new Set());
  const [colPanelOpen, setColPanelOpen] = useState(false);
  const [crossFilterLocalCol, setCrossFilterLocalCol] = useState(0);
  const [crossFilterExtHeaders, setCrossFilterExtHeaders] = useState<string[]>([]);
  const [crossFilterExtRows, setCrossFilterExtRows] = useState<string[][]>([]);
  const [crossFilterExtValueCol, setCrossFilterExtValueCol] = useState(0);
  const [crossFilterMode, setCrossFilterMode] = useState<'in' | 'notIn'>('in');
  const [crossFilterName, setCrossFilterName] = useState('');
  const [crossFilterGateCol, setCrossFilterGateCol] = useState<number | null>(null);
  const [crossFilterGateValue, setCrossFilterGateValue] = useState('');
  const [crossFilterError, setCrossFilterError] = useState('');
  const [savedCrossFilter, setSavedCrossFilter] = useState<DatasetQuery['crossFilter']>(null);
  const zhUI = locale.startsWith('zh');
  const [selected, setSelected] = useState<Set<number>>(() => {
    const initial = storedSelection ?? Array.from({ length: totalRows }, (_, index) => index);
    return new Set(initial);
  });

  const crossFilterValue = useMemo(() => {
    if (savedCrossFilter) return savedCrossFilter;
    if (crossFilterExtRows.length === 0) return null;
    const allowedValues = crossFilterAllowedValues(crossFilterExtRows, crossFilterExtValueCol, crossFilterGateCol, crossFilterGateValue);
    return { localColumn: crossFilterLocalCol, allowedValues, mode: crossFilterMode };
  }, [savedCrossFilter, crossFilterExtRows, crossFilterExtValueCol, crossFilterGateCol, crossFilterGateValue, crossFilterLocalCol, crossFilterMode]);

  const query = useMemo<DatasetQuery>(
    () => ({
      search,
      sortColumn,
      sortDirection,
      rangeStart: parsePositiveInput(rangeStart),
      rangeEnd: parsePositiveInput(rangeEnd),
      skip: parsePositiveInput(skip) ?? 0,
      dedupeColumn,
      ...(rules.length > 0 ? { rules, ruleCombine } : {}),
      ...(sortRules.length > 0 ? { sortRules } : {}),
      ...(crossFilterValue ? { crossFilter: crossFilterValue } : {}),
    }),
    [search, sortColumn, sortDirection, rangeStart, rangeEnd, skip, dedupeColumn, rules, ruleCombine, sortRules, crossFilterValue],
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
    setRules(f.rules ?? []);
    setRuleCombine(f.ruleCombine ?? 'AND');
    setSortRules(f.sortRules ?? []);
    setSavedCrossFilter(f.crossFilter ?? null);
    setCrossFilterExtRows([]);
    setCrossFilterExtHeaders([]);
    setCrossFilterName(f.crossFilter ? (zhUI ? '已载入模板中的关联过滤' : 'Loaded cross filter from preset') : '');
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

        {/* #335 Column visibility */}
        <div className="rounded border border-border bg-surface-2/30 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <button type="button" aria-expanded={colPanelOpen} onClick={() => setColPanelOpen((v) => !v)} className="font-medium text-text hover:text-accent">
              {zhUI ? (colPanelOpen ? '▾ 显示列设置' : '▸ 显示列设置') : (colPanelOpen ? '▾ Column visibility' : '▸ Column visibility')}
            </button>
            {hiddenColumns.size > 0 && <span className="text-[11px] text-muted">{(zhUI ? '已隐藏 ' : 'Hidden ') + hiddenColumns.size}</span>}
          </div>
          {colPanelOpen && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setHiddenColumns(new Set())} className="rounded border border-border px-2 py-1 text-[11px] text-text hover:bg-surface-2">{zhUI ? '全部显示' : 'Show all'}</button>
            {dataset.headers.map((h, i) => (
              <label key={i} className="flex items-center gap-1 rounded border border-border/60 px-2 py-0.5 text-[11px] text-text">
                <input
                  type="checkbox"
                  checked={!hiddenColumns.has(i)}
                  aria-label={(zhUI ? '显示列 ' : 'Show column ') + (h || String(i + 1))}
                  onChange={(ev) => setHiddenColumns((prev) => { const next = new Set(prev); if (ev.target.checked) next.delete(i); else next.add(i); return next; })}
                />
                <span className="max-w-36 truncate">{h || ('#' + (i + 1))}</span>
              </label>
            ))}
          </div>
          )}
        </div>
        {/* #333 Multi-rule filtering + template persistence */}
        <div className="rounded border border-border bg-surface-2/20 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-text">{zhUI ? '多条件筛选' : 'Filter rules'}</span>
            <select aria-label={zhUI ? '条件组合逻辑' : 'Rule combine'} value={ruleCombine} onChange={(ev) => { setRuleCombine(ev.target.value as 'AND' | 'OR'); setPage(0); }} className={`${inputCls} w-28`}>
              <option value="AND">{zhUI ? '全部满足 (AND)' : 'Match ALL (AND)'}</option>
              <option value="OR">{zhUI ? '任一满足 (OR)' : 'Match ANY (OR)'}</option>
            </select>
            <button
              type="button"
              onClick={() => setRules((prev) => [...prev, { column: 0, op: 'eq', value: '' }])}
              className="rounded border border-border px-2 py-1 text-[11px] text-text hover:bg-surface-2"
            >
              + {zhUI ? '添加条件' : 'Add rule'}
            </button>
            {rules.length > 0 && (
              <button type="button" onClick={() => setRules([])} className="rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-surface-2">{zhUI ? '清空条件' : 'Clear rules'}</button>
            )}
          </div>
          {rules.length > 0 && (
            <div className="mt-2 flex flex-col gap-1.5">
              {rules.map((rule, ri) => (
                <div key={ri} className="flex flex-wrap items-center gap-1.5">
                  <select aria-label={zhUI ? '条件列' : 'Rule column'} value={rule.column} onChange={(ev) => setRules((prev) => prev.map((r, i) => i === ri ? { ...r, column: Number(ev.target.value) } : r))} className={`${inputCls} w-32`}>
                    {dataset.headers.map((h, i) => <option key={i} value={i}>{h || ('#' + (i + 1))}</option>)}
                  </select>
                  <select aria-label={zhUI ? '条件操作符' : 'Rule operator'} value={rule.op} onChange={(ev) => setRules((prev) => prev.map((r, i) => i === ri ? { ...r, op: ev.target.value as DatasetFilterOp } : r))} className={`${inputCls} w-32`}>
                    <option value="eq">=</option>
                    <option value="neq">≠</option>
                    <option value="contains">{zhUI ? '包含' : 'Contains'}</option>
                    <option value="notContains">{zhUI ? '不包含' : 'Not contains'}</option>
                    <option value="gt">&gt;</option>
                    <option value="gte">≥</option>
                    <option value="lt">&lt;</option>
                    <option value="lte">≤</option>
                    <option value="between">{zhUI ? '区间' : 'Between'}</option>
                    <option value="empty">{zhUI ? '为空' : 'Empty'}</option>
                    <option value="notEmpty">{zhUI ? '非空' : 'Not empty'}</option>
                  </select>
                  {rule.op !== 'empty' && rule.op !== 'notEmpty' && (
                    <input value={rule.value ?? ''} aria-label={zhUI ? '条件值' : 'Rule value'} onChange={(ev) => setRules((prev) => prev.map((r, i) => i === ri ? { ...r, value: ev.target.value } : r))} className={`${inputCls} w-32`} placeholder={zhUI ? '值' : 'Value'} />
                  )}
                  {rule.op === 'between' && (
                    <input value={rule.value2 ?? ''} aria-label={zhUI ? '区间上限' : 'Upper bound'} onChange={(ev) => setRules((prev) => prev.map((r, i) => i === ri ? { ...r, value2: ev.target.value } : r))} className={`${inputCls} w-28`} placeholder={zhUI ? '至' : 'To'} />
                  )}
                  <button type="button" onClick={() => setRules((prev) => prev.filter((_, i) => i !== ri))} aria-label={zhUI ? '删除条件' : 'Remove rule'} className="px-1.5 text-muted hover:text-red-500">✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* #336 Multi-field sort priority */}
        <div className="rounded border border-border bg-surface-2/20 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-text">{zhUI ? '多字段排序（优先级从上到下）' : 'Multi-column sort (top priority first)'}</span>
            <button
              type="button"
              onClick={() => setSortRules((prev) => [...prev, { column: sortColumn ?? 0, direction: 'asc' }])}
              className="rounded border border-border px-2 py-1 text-[11px] text-text hover:bg-surface-2"
            >
              + {zhUI ? '添加排序字段' : 'Add sort level'}
            </button>
            {sortRules.length > 0 && (
              <>
                <span className="text-[10px] text-muted">{zhUI ? '多级排序生效中（覆盖上方单列排序）' : 'Overrides single-column sort above'}</span>
                <button type="button" onClick={() => setSortRules([])} className="rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-surface-2">{zhUI ? '清空' : 'Clear'}</button>
              </>
            )}
          </div>
          {sortRules.length > 0 && (
            <div className="mt-2 flex flex-col gap-1.5">
              {sortRules.map((sr, si) => (
                <div key={si} className="flex items-center gap-2">
                  <span className="w-6 text-muted font-mono">{si + 1}.</span>
                  <select aria-label={zhUI ? '排序字段' : 'Sort column'} value={sr.column} onChange={(ev) => setSortRules((prev) => prev.map((r, i) => i === si ? { ...r, column: Number(ev.target.value) } : r))} className={`${inputCls} w-36`}>
                    {dataset.headers.map((h, i) => <option key={i} value={i}>{h || ('#' + (i + 1))}</option>)}
                  </select>
                  <select aria-label={zhUI ? '排序方向' : 'Sort direction'} value={sr.direction} onChange={(ev) => setSortRules((prev) => prev.map((r, i) => i === si ? { ...r, direction: ev.target.value as DatasetSortDirection } : r))} className={`${inputCls} w-24`}>
                    <option value="asc">{q.asc}</option>
                    <option value="desc">{q.desc}</option>
                  </select>
                  <button type="button" disabled={si === 0} onClick={() => setSortRules((prev) => { const next = [...prev]; const a = next[si - 1]; const b = next[si]; if (a && b) { next[si - 1] = b; next[si] = a; } return next; })} aria-label={zhUI ? '上移排序' : 'Move sort up'} className="px-1.5 text-muted hover:text-text disabled:opacity-30">↑</button>
                  <button type="button" disabled={si === sortRules.length - 1} onClick={() => setSortRules((prev) => { const next = [...prev]; const a = next[si]; const b = next[si + 1]; if (a && b) { next[si] = b; next[si + 1] = a; } return next; })} aria-label={zhUI ? '下移排序' : 'Move sort down'} className="px-1.5 text-muted hover:text-text disabled:opacity-30">↓</button>
                  <button type="button" onClick={() => setSortRules((prev) => prev.filter((_, i) => i !== si))} aria-label={zhUI ? '删除排序' : 'Remove sort'} className="px-1 text-muted hover:text-red-500">✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* #344 Cross-source CSV relation filter */}
        <div className="rounded border border-border bg-surface-2/20 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-text">{zhUI ? '跨源关联过滤（外部 CSV）' : 'Cross-source filter (external CSV)'}</span>
            <label className="cursor-pointer rounded border border-border px-2 py-1 text-[11px] text-text hover:bg-surface-2">
              {zhUI ? '选择外部 CSV…' : 'Choose external CSV…'}
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = '';
                  if (!file) return;
                  void parseCsvFile(file).then((res) => {
                    if (res.ok) {
                      setCrossFilterExtHeaders(res.value.headers);
                      setCrossFilterExtRows(res.value.rows);
                      setCrossFilterExtValueCol(0);
                      setCrossFilterGateCol(null);
                      setCrossFilterGateValue('');
                      setCrossFilterName(file.name);
                      setSavedCrossFilter(null);
                      setCrossFilterError('');
                    } else {
                      setCrossFilterError(zhUI ? 'CSV 解析失败：' + String(res.error) : 'CSV parse failed: ' + String(res.error));
                    }
                  });
                }}
              />
            </label>
            {crossFilterName && <span className="text-emerald-600">{crossFilterName}</span>}
            {crossFilterExtRows.length > 0 && (
              <button type="button" onClick={() => { setCrossFilterExtRows([]); setCrossFilterExtHeaders([]); setCrossFilterName(''); setSavedCrossFilter(null); }} className="rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-surface-2">{zhUI ? '关闭关联' : 'Disable'}</button>
            )}
          </div>
          {(crossFilterExtRows.length > 0 || savedCrossFilter) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-muted">{zhUI ? '本表列' : 'Local column'}</span>
              <select aria-label={zhUI ? '关联本表列' : 'Cross local column'} value={crossFilterLocalCol} onChange={(ev) => { setCrossFilterLocalCol(Number(ev.target.value)); setSavedCrossFilter(null); }} className={`${inputCls} w-28`}>
                {dataset.headers.map((h, i) => <option key={i} value={i}>{h || ('#' + (i + 1))}</option>)}
              </select>
              <span className="text-muted">{zhUI ? '匹配方式' : 'Mode'}</span>
              <select aria-label={zhUI ? '关联匹配方式' : 'Cross match mode'} value={crossFilterMode} onChange={(ev) => { setCrossFilterMode(ev.target.value as 'in' | 'notIn'); setSavedCrossFilter(null); }} className={`${inputCls} w-32`}>
                <option value="in">{zhUI ? '存在于外部值集' : 'In set'}</option>
                <option value="notIn">{zhUI ? '不存在于外部值集' : 'Not in set'}</option>
              </select>
              {crossFilterExtRows.length > 0 && (
                <>
                  <span className="text-muted">{zhUI ? '外部取值列' : 'External value col'}</span>
                  <select aria-label={zhUI ? '外部取值列' : 'External value column'} value={crossFilterExtValueCol} onChange={(ev) => { setCrossFilterExtValueCol(Number(ev.target.value)); }} className={`${inputCls} w-28`}>
                    {crossFilterExtHeaders.map((h, i) => <option key={i} value={i}>{h || ('#' + (i + 1))}</option>)}
                  </select>
                  <span className="text-muted">{zhUI ? '外部前置条件' : 'Gate'}</span>
                  <select aria-label={zhUI ? '外部前置条件列' : 'External gate column'} value={crossFilterGateCol === null ? '' : String(crossFilterGateCol)} onChange={(ev) => setCrossFilterGateCol(ev.target.value === '' ? null : Number(ev.target.value))} className={`${inputCls} w-24`}>
                    <option value="">{zhUI ? '无' : 'None'}</option>
                    {crossFilterExtHeaders.map((h, i) => <option key={i} value={i}>{h || ('#' + (i + 1))}</option>)}
                  </select>
                  {crossFilterGateCol !== null && (
                    <input value={crossFilterGateValue} onChange={(ev) => setCrossFilterGateValue(ev.target.value)} placeholder={zhUI ? '等于此值' : 'Equals'} className={`${inputCls} w-24`} />
                  )}
                  <span className="text-muted">
                    {zhUI ? '外部 ' + crossFilterExtRows.length + ' 行' : crossFilterExtRows.length + ' ext rows'}
                  </span>
                </>
              )}
            </div>
          )}
          {crossFilterError && <p className="mt-1 text-red-500">{crossFilterError}</p>}
        </div>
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
                {dataset.headers.map((header, index) => ({ header, index })).filter(({ index }) => !hiddenColumns.has(index)).map(({ header, index }) => (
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
                    {dataset.headers.map((_, columnIndex) => ({ columnIndex })).filter(({ columnIndex }) => !hiddenColumns.has(columnIndex)).map(({ columnIndex }) => {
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

