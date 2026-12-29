import { useState, useRef, type ChangeEvent } from 'react';
import {
  ArrowPathIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleStackIcon,
  Cog6ToothIcon,
  FunnelIcon,
  InformationCircleIcon,
  PlusIcon,
  TableCellsIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import { useLabelStore, selectEditorFrozen, currentPageLabel } from '../../store/labelStore';
import { formatDelivery } from '@lwlabel/core/lib/storedFormat';
import { datasetDisplayName, dbRefDisplayName } from '@lwlabel/core/types/DataSource';
import { currentDataContext, isCurrentDataContext } from '../../store/datasetActions';
import { useDbConnectActions } from '../../hooks/useDbConnectActions';
import { formatTemplate } from '../../lib/formatTemplate';
import { isDesktopShell } from '../../lib/platform';
import {
  FN_NUMBER_MIN,
  FN_NUMBER_MAX,
  nextFreeFnNumber,
  nextDefaultVariableName,
  isValidVariableName,
  type Variable,
} from '@lwlabel/core/types/Variable';
import { inputCls } from '../Properties/styles';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Tooltip } from '../ui/Tooltip';
import { useT } from '../../hooks/useT';
import type { Translations } from '../../locales';
import {
  activeCellValue,
  buildActiveRow,
  getVariableSource,
  makeVariableValueOf,
  type VariableSource,
} from '@lwlabel/core/lib/variableBinding';
import { countBindings } from '@lwlabel/core/lib/variableField';
import { textSourcesOf } from '@lwlabel/core/lib/textSource';
import { textSourceLookup } from '@lwlabel/core/lib/markerResolve';
import { checkFormula } from '@lwlabel/core/lib/formula';
import { PROMPT_MAX_LENGTH } from '@lwlabel/core/types/Variable';
import { formulaStrings, type FormulaStrings } from '../../locales/formulaStrings';
import { VariableSourceBadge } from './VariableSourceBadge';
import { PrintFormDesignerDialog } from './PrintFormDesignerDialog';
import { SerialCounterDialog } from './SerialCounterDialog';
import { serialCounterStrings } from '../../locales/serialCounterStrings';
import { DatasetBrowserModal } from './DatasetBrowserModal';
import { datasetBrowserStrings } from '../../locales/datasetBrowserStrings';
import { DateFnPalette } from './DateFnPalette';
import { printFormStrings } from '../../locales/printFormStrings';
import { ClipboardDocumentListIcon } from '@heroicons/react/16/solid';
import { inputModeOf, type FieldInputMode } from '@lwlabel/core/lib/inputMode';
import { variableDetailStrings } from '../../locales/variableDetailStrings';
import { CompositeTemplateDialog } from './CompositeTemplateDialog';
import { TransformDialog } from './TransformDialog';
import { ScriptsDialog } from './ScriptsDialog';
import type { DocumentScripts } from '@lwlabel/core/types/LabelConfig';

export function VariablesPanel({ mobile = false }: { mobile?: boolean } = {}) {
  const t = useT();
  const tv = t.variables;
  const locale = useLabelStore((s) => s.locale);
  const fx = formulaStrings(locale);
  const qb = datasetBrowserStrings(locale);
  const variables = useLabelStore((s) => s.variables);
  const showZpl = useLabelStore((s) => s.showZplCommands);
  const pages = useLabelStore((s) => s.pages);
  const pageIndex = useLabelStore((s) => s.currentPageIndex);
  const addVariable = useLabelStore((s) => s.addVariable);
  const updateVariable = useLabelStore((s) => s.updateVariable);
  const setVariableInputMode = useLabelStore((s) => s.setVariableInputMode);
  const removeVariable = useLabelStore((s) => s.removeVariable);
  const dataset = useLabelStore((s) => s.dataset);
  const datasetRowSelection = useLabelStore((s) => s.datasetRowSelection);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const clearDataset = useLabelStore((s) => s.clearDataset);
  const setActiveRow = useLabelStore((s) => s.setActiveRow);
  const setColumnMapping = useLabelStore((s) => s.setColumnMapping);
  const openMappingModal = useLabelStore((s) => s.openMappingModal);
  const openConnectWizard = useLabelStore((s) => s.openConnectWizard);
  const dataRenderMode = useLabelStore((s) => s.canvasSettings.dataRenderMode);
  const setCanvasSettings = useLabelStore((s) => s.setCanvasSettings);
  const dataSourceRef = useLabelStore((s) => s.dataSourceRef);
  const pageTemplate = useLabelStore((s) => currentPageLabel(s).storedFormatPath);
  const pageWay = useLabelStore((s) => formatDelivery(currentPageLabel(s)));
  const setSidebarTab = useLabelStore((s) => s.setSidebarTab);
  const selectObjects = useLabelStore((s) => s.selectObjects);
  const editorFrozen = useLabelStore(selectEditorFrozen);
  const { reconnect } = useDbConnectActions();
  // The discard confirm is destructive and scoped to the dataset it was opened
  // for; hold the data-context epoch (not a bare bool) so a document swap while
  // it's open can't resurface it and clearDataset a different, newer dataset.
  const [discardToken, setDiscardToken] = useState<number | null>(null);
  const discardOpen = discardToken !== null && isCurrentDataContext(discardToken);
  // setActiveRow no-ops while frozen (see dataSlice); disable the steppers.
  const rowStepDisabled = dataRenderMode === 'schema' || editorFrozen;
  // A db-linked design with no rows this session offers one-click reconnect
  // (desktop only, the connector is native). The saved-mapping hint is the
  // mutually-exclusive fallback, so both gate on this one rule.
  const canReconnect = !dataset && dataSourceRef?.kind === 'db' && isDesktopShell;

  // Mapping completeness for the badge's secondary line. Reuse the core
  // "is this variable live-bound" rule (getVariableSource) so this count can't
  // drift from the per-row badges below or VariableCsvPanel's mapped count.
  const mappedCount = variables.filter(
    (v) => getVariableSource(v, dataset, columnMapping) === 'bound',
  ).length;

  // Active row of the connected dataset; feeds each variable's default-field
  // placeholder. Follows the row stepper because dataset (with its
  // activeRowIndex) is a store subscription.
  const activeRow = buildActiveRow(dataset, columnMapping, currentPageLabel(useLabelStore.getState()));

  const [pendingDelete, setPendingDelete] = useState<Variable | null>(null);
  const [formDesignerOpen, setFormDesignerOpen] = useState(false);
  const [serialCountersOpen, setSerialCountersOpen] = useState(false);
  const sc = serialCounterStrings(locale);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [editingCompositeId, setEditingCompositeId] = useState<string | null>(null);
  const [editingTransformId, setEditingTransformId] = useState<string | null>(null);
  const [scriptsOpen, setScriptsOpen] = useState(false);
  const labelScripts = useLabelStore((s) => s.label.scripts);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const pf = printFormStrings(locale);
  const vd = variableDetailStrings(locale);
  const dataColumns = dataset?.headers ?? columnMapping?.headerSnapshot ?? [];
  const compositePreviewValues = Object.fromEntries(
    variables.map((v) => [v.name, activeCellValue(v, activeRow) ?? v.defaultValue]),
  );
  const selectedBatchRows = dataset
    ? datasetRowSelection === null
      ? dataset.rows.length
      : Math.min(datasetRowSelection.length, dataset.rows.length)
    : 0;

  // Per-row local rejection state. The store silently no-ops invalid
  // updates (collision / range), so the input would visually snap back
  // without explanation. Tracking the rejection here lets us flash a
  // one-line hint under the offending input.
  const [rowError, setRowError] = useState<Record<string, string>>({});
  /** Panel-wide message for the one case that has no row to attach to:
   *  add-variable rejected because all 99 slots are taken. */
  const [panelError, setPanelError] = useState<string | null>(null);

  // An external update (undo/redo, File>Open, MCP push) changes a variable's
  // identity outside tryUpdate, leaving its stale rejection hint. Drop any
  // rowError whose variable object changed since the last render.
  const [prevVars, setPrevVars] = useState(variables);
  if (prevVars !== variables) {
    setPrevVars(variables);
    const byId = new Map(prevVars.map((v) => [v.id, v]));
    setRowError((prev) => {
      const kept = Object.entries(prev).filter(
        ([id]) => variables.find((v) => v.id === id) === byId.get(id),
      );
      return kept.length === Object.keys(prev).length ? prev : Object.fromEntries(kept);
    });
  }

  const bindingCounts = countBindings(pages, variables);
  // Formula results for the row previews: the same resolver the canvas uses, so
  // a "结果" line never disagrees with what the label shows. Named text sources
  // of the current page are readable from formulas too.
  const sources = textSourcesOf(pages[pageIndex]?.objects ?? [], variables);
  const valueOf = makeVariableValueOf(
    variables,
    (v) => activeCellValue(v, activeRow) ?? v.defaultValue,
    'preview',
    undefined,
    textSourceLookup(sources, undefined, 'byte'),
  );
  const allSlotsTaken =
    nextFreeFnNumber(variables.map((v) => v.fnNumber)) === null;

  const handleAdd = () => {
    const base = nextDefaultVariableName(variables);
    const id = addVariable({ name: base });
    if (id === null) {
      // Name collisions on a fresh `var_n` are essentially impossible
      // since `n` is unique; the only realistic null path is exhausted
      // ^FN slots.
      setPanelError(tv.noSlotsLeft);
      return;
    }
    setPanelError(null);
  };

  const setRowMsg = (id: string, msg: string) =>
    setRowError((prev) => ({ ...prev, [id]: msg }));

  const tryUpdate = (id: string, changes: Partial<Variable>, errKey: string) => {
    const before = variables.find((v) => v.id === id);
    updateVariable(id, changes);
    const after = useLabelStore.getState().variables.find((v) => v.id === id);
    // The store applies updates by reference replacement; if nothing
    // changed the rejection happened (uniqueness / range). `before` is a
    // snapshot of the pre-update entry, so reference equality means the
    // store kept the old one verbatim.
    if (before && after === before) {
      setRowMsg(id, errKey);
    } else {
      setRowError((prev) => {
        if (!(id in prev)) return prev;
        // Destructure-omit the cleared key. Dynamic `delete` is linted
        // out for hot-paths; rest-spread is the idiomatic alternative.
        const { [id]: _drop, ...next } = prev;
        void _drop;
        return next;
      });
    }
  };

  return (
    <div className={mobile ? 'm-vars' : 'flex flex-col gap-3 p-3'}>
      {pageTemplate !== undefined && (
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-muted">
          <span className="truncate">{formatTemplate(t.template.pageTemplateFmt, { path: pageTemplate, way: t.delivery[pageWay] })}</span>
          <button
            type="button"
            onClick={() => {
              // The template card sits in the page block, which shows only while nothing is selected.
              selectObjects([]);
              setSidebarTab('properties');
            }}
            className="shrink-0 text-accent hover:underline"
          >
            {t.template.openPage}
          </button>
        </div>
      )}
      {variables.length > 0 && (
        <div className="flex items-start justify-between gap-2">
          {/* Persistent entry: the empty-state CTA is gone once variables exist,
              but connecting data is exactly then most useful. */}
          <button
            onClick={openConnectWizard}
            disabled={editorFrozen}
            className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono text-muted hover:text-text hover:bg-surface-2 border border-border disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <TableCellsIcon className="w-3 h-3" />
            {tv.connectData}
          </button>
          <Tooltip
            content={
              dataRenderMode === 'preview'
                ? dataset
                  ? tv.csvBadgePreviewTip
                  : tv.csvBadgePreviewTipNoCsv
                : tv.csvBadgeSchemaTip
            }
          >
            <button
              onClick={() =>
                setCanvasSettings({
                  dataRenderMode:
                    dataRenderMode === 'preview' ? 'schema' : 'preview',
                })
              }
              className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                dataRenderMode === 'preview'
                  ? 'text-accent bg-accent-dim'
                  : 'text-muted hover:text-text hover:bg-surface-2 border border-border'
              }`}
            >
              {dataRenderMode === 'preview' ? tv.csvBadgePreviewMode : tv.csvBadgeSchemaMode}
            </button>
          </Tooltip>
        </div>
      )}

      {canReconnect && dataSourceRef?.kind === 'db' && (
        /* Design carries a database link but no rows in this session;
           one click re-fetches (or falls back to the connect dialog when
           the saved profile is gone on this machine). */
        <div className="flex flex-col gap-1 px-2 py-1.5 rounded border border-amber-500/40 bg-amber-500/5 font-mono text-[10px] text-text">
          <div className="flex items-center gap-1.5">
            <CircleStackIcon className="w-3 h-3 shrink-0 text-amber-400" />
            <span className="flex-1 min-w-0 truncate text-amber-300">
              {tv.dbReconnectTitle}
            </span>
          </div>
          <p className="text-muted truncate">
            {dbRefDisplayName(dataSourceRef)}
          </p>
          <button
            onClick={reconnect}
            disabled={editorFrozen}
            className="self-start flex items-center gap-1.5 px-2 py-1 rounded text-[10px] border border-border text-text hover:bg-surface-2 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowPathIcon className="w-3 h-3" />
            {tv.dbReconnectAction}
          </button>
        </div>
      )}

      {/* Web can't reconnect (Rust connector), so a db-linked design falls
          back to the generic saved-mapping hint there. */}
      {!dataset && !canReconnect && columnMapping && Object.keys(columnMapping.bindings).length > 0 && (
        /* Mapping persisted (design.json or localStorage) but no CSV
           data in this session; reload, Discard CSV, or opening a
           saved design. Surface it so the saved bindings don't look
           lost. User re-imports via the File menu's "Import CSV data"
           to bring values back; the X here drops the mapping entirely. */
        <div className="flex flex-col gap-1 px-2 py-1.5 rounded border border-amber-500/40 bg-amber-500/5 font-mono text-[10px] text-text">
          <div className="flex items-center gap-1.5">
            <TableCellsIcon className="w-3 h-3 shrink-0 text-amber-400" />
            <span className="flex-1 min-w-0 text-amber-300">
              {tv.csvSavedMappingTitle}
            </span>
            <Tooltip content={tv.csvSavedMappingDiscard}>
              <button
                onClick={() => setColumnMapping(null)}
                aria-label={tv.csvSavedMappingDiscard}
                disabled={editorFrozen}
                className="shrink-0 text-muted hover:text-amber-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </Tooltip>
          </div>
          <p className="text-muted">
            {tv.csvSavedMappingDescFmt
              .replace('{mapped}', String(Object.keys(columnMapping.bindings).length))
              .replace('{total}', String(variables.length))}
          </p>
        </div>
      )}

      {dataset && (
        <div className="flex flex-col gap-1 px-2 py-1.5 rounded border border-border bg-surface-2 font-mono text-[10px] text-text">
          <div className="flex items-center gap-1.5">
            <TableCellsIcon className="w-3 h-3 shrink-0 text-muted" />
            <span
              className="truncate flex-1 min-w-0"
              title={datasetDisplayName(dataset.source)}
            >
              {datasetDisplayName(dataset.source)}
            </span>
            <Tooltip content={qb.open}>
              <button
                onClick={() => setBrowserOpen(true)}
                aria-label={qb.open}
                className="shrink-0 text-muted hover:text-text transition-colors"
              >
                <FunnelIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content={tv.csvBadgeConfigureMapping}>
              <button
                onClick={openMappingModal}
                aria-label={tv.csvBadgeConfigureMapping}
                disabled={editorFrozen}
                className="shrink-0 text-muted hover:text-text disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <Cog6ToothIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content={tv.csvBadgeDiscardCsv}>
              <button
                onClick={() => setDiscardToken(currentDataContext())}
                aria-label={tv.csvBadgeDiscardCsv}
                className="shrink-0 text-muted hover:text-amber-400 transition-colors"
              >
                <XMarkIcon className="w-3 h-3" />
              </button>
            </Tooltip>
          </div>
          <p className="text-muted">
            {tv.csvBadgeRowsMappedFmt
              .replace('{rowCount}', String(dataset.source.rowCount))
              .replace('{mapped}', String(mappedCount))
              .replace('{total}', String(variables.length))}
          </p>
          {datasetRowSelection !== null && (
            <div className="flex items-center gap-1.5 rounded bg-accent/10 px-1.5 py-1 text-accent">
              <span className="flex-1 min-w-0 truncate">
                {qb.subsetActiveFmt
                  .replace('{n}', String(selectedBatchRows))
                  .replace('{total}', String(dataset.rows.length))}
              </span>
              <button
                type="button"
                onClick={() => setBrowserOpen(true)}
                className="shrink-0 underline decoration-dotted hover:no-underline"
              >
                {qb.open}
              </button>
            </div>
          )}
          {/* Narrowed by shape: a zpl source carries no truncation flag. */}
          {'truncated' in dataset.source && dataset.source.truncated && (
            <p className="text-amber-400">
              {formatTemplate(tv.dbTruncatedFmt, { n: String(dataset.source.rowCount) })}
            </p>
          )}
          {dataset.rows.length > 0 && (
            <div className="flex items-center gap-1 pt-0.5">
              <Tooltip content={tv.csvBadgePrevRow}>
                <button
                  onClick={() => setActiveRow(dataset.activeRowIndex - 1)}
                  disabled={dataset.activeRowIndex === 0 || rowStepDisabled}
                  aria-label={tv.csvBadgePrevRow}
                  className="p-0.5 rounded text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronLeftIcon className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
              <span className="text-muted">{tv.csvBadgeRowLabel}</span>
              <input
                type="number"
                min={1}
                max={dataset.rows.length}
                value={dataset.activeRowIndex + 1}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  if (!Number.isNaN(n)) setActiveRow(n - 1);
                }}
                disabled={rowStepDisabled}
                className="w-10 bg-surface-2 border border-border rounded px-1 py-0 text-[10px] font-mono text-text focus:border-accent focus:outline-none text-center disabled:opacity-30 disabled:cursor-not-allowed"
              />
              <span className="text-muted">/ {dataset.rows.length}</span>
              <Tooltip content={tv.csvBadgeNextRow}>
                <button
                  onClick={() => setActiveRow(dataset.activeRowIndex + 1)}
                  disabled={dataset.activeRowIndex === dataset.rows.length - 1 || rowStepDisabled}
                  aria-label={tv.csvBadgeNextRow}
                  className="p-0.5 rounded text-muted hover:text-text hover:bg-surface-2 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronRightIcon className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      )}

      {variables.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[10px] text-muted italic">{tv.empty}</p>
          <button
            onClick={openConnectWizard}
            disabled={editorFrozen}
            className="self-start mt-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-mono bg-accent text-bg hover:opacity-90 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
          >
            <TableCellsIcon className="w-3.5 h-3.5" />
            {tv.connectData}
          </button>
        </div>
      ) : (
        <ul className={mobile ? 'm-var-list' : 'flex flex-col gap-3'}>
          {variables.map((entry) => {
            const source = getVariableSource(entry, dataset, columnMapping);
            const boundHeader = columnMapping?.bindings[entry.id];
            return (
              <VariableRow
                key={entry.id}
                variable={entry}
                bindings={bindingCounts.get(entry.id) ?? 0}
                source={source}
                boundHeader={boundHeader}
                boundCellValue={activeCellValue(entry, activeRow)}
                error={rowError[entry.id]}
                showZpl={showZpl}
                disabled={editorFrozen}
                tv={tv}
                onChangeName={(name) =>
                  tryUpdate(
                    entry.id,
                    { name },
                    isValidVariableName(name.trim()) ? tv.nameInUse : tv.nameInvalid,
                  )
                }
                onChangeFnNumber={(fnNumber) =>
                  tryUpdate(entry.id, { fnNumber }, tv.slotInUse)
                }
                onChangeDefault={(defaultValue) =>
                  tryUpdate(entry.id, { defaultValue }, '')
                }
                onChangePrompt={(prompt) => tryUpdate(entry.id, { prompt }, '')}
                onChangeKind={(kind) =>
                  tryUpdate(
                    entry.id,
                    { kind, ...(kind === 'expr' && entry.compositeSegments ? { compositeSegments: undefined } : {}) },
                    '',
                  )
                }
                onChangeFormula={(formula) => tryUpdate(entry.id, { formula }, '')}
                inputMode={inputModeOf(entry, columnMapping)}
                columns={dataColumns}
                onChangeInputMode={(mode, column) => setVariableInputMode(entry.id, mode, column ? { column } : undefined)}
                onEditComposite={() => setEditingCompositeId(entry.id)}
                onEditTransforms={() => setEditingTransformId(entry.id)}
                onClearComposite={() => updateVariable(entry.id, { compositeSegments: undefined })}
                vd={vd}
                formulaValue={valueOf(entry.name) ?? ''}
                fx={fx}
                onRequestDelete={() => setPendingDelete(entry)}
                onDirtyChange={() =>
                  setRowError((prev) => {
                    if (!(entry.id in prev)) return prev;
                    const { [entry.id]: _drop, ...rest } = prev;
                    void _drop;
                    return rest;
                  })
                }
                mobile={mobile}
              />
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={handleAdd}
          disabled={allSlotsTaken || editorFrozen}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-mono border border-dashed border-border text-muted hover:text-text hover:border-border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          {tv.add}
        </button>
        <Tooltip content={tv.panelHint}>
          <button type="button" aria-label={tv.panelHint} className="shrink-0 text-muted/60 hover:text-text cursor-help">
            <InformationCircleIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={() => setFormDesignerOpen(true)}
          disabled={editorFrozen}
          className="flex shrink-0 items-center gap-1.5 px-2 py-1.5 rounded text-xs font-mono border border-border text-muted hover:text-text hover:border-border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ClipboardDocumentListIcon className="w-3.5 h-3.5" />
          {pf.openDesigner}
        </button>
        <button
          type="button"
          onClick={() => setSerialCountersOpen(true)}
          className="flex shrink-0 items-center gap-1.5 px-2 py-1.5 rounded text-xs font-mono border border-border text-muted hover:text-text hover:border-border-2 transition-colors"
        >
          <ArrowPathIcon className="w-3.5 h-3.5" />
          {sc.title}
        </button>
        <button
          type="button"
          onClick={() => setScriptsOpen(true)}
          disabled={editorFrozen}
          className={`flex shrink-0 items-center gap-1.5 rounded px-2 py-1.5 text-xs font-mono border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            labelScripts && Object.values(labelScripts).some((v) => (v ?? '').trim())
              ? 'border-indigo/40 bg-indigo/10 text-indigo'
              : 'border-border text-muted hover:text-text hover:border-border-2'
          }`}
        >
          {'{ } '}{vd.scriptsButton}
        </button>
      </div>

      {panelError && (
        <p className="font-mono text-[10px] text-amber-400">{panelError}</p>
      )}

      {pendingDelete && (
        <ConfirmDialog
          message={formatDeleteMessage(
            tv,
            pendingDelete.name,
            bindingCounts.get(pendingDelete.id) ?? 0,
          )}
          confirmLabel={tv.confirmDelete}
          cancelLabel={tv.cancel}
          destructive
          onConfirm={() => {
            removeVariable(pendingDelete.id);
            setPendingDelete(null);
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}

      {discardOpen && dataset && (
        <ConfirmDialog
          message={
            dataset.source.kind === 'db'
              ? tv.dbDiscardConfirmFmt
              : dataset.source.kind === 'excel'
                ? tv.excelDiscardConfirm
                : dataset.source.kind === 'zpl'
                  ? tv.zplDiscardConfirm
                  : tv.csvDiscardConfirmFmt.replace('{filename}', dataset.source.filename)
          }
          confirmLabel={tv.csvDiscardConfirmAction}
          cancelLabel={tv.cancel}
          destructive
          onConfirm={() => {
            clearDataset();
            setDiscardToken(null);
          }}
          onCancel={() => setDiscardToken(null)}
        />
      )}

      {browserOpen && dataset && <DatasetBrowserModal onClose={() => setBrowserOpen(false)} />}

      {formDesignerOpen && <PrintFormDesignerDialog onClose={() => setFormDesignerOpen(false)} />}
      {serialCountersOpen && <SerialCounterDialog onClose={() => setSerialCountersOpen(false)} />}

      {editingTransformId && (() => {
        const transformVar = variables.find((v) => v.id === editingTransformId);
        if (!transformVar) return null;
        const rawSample = activeCellValue(transformVar, activeRow) ?? transformVar.defaultValue;
        return (
          <TransformDialog
            variableName={transformVar.name}
            initialSteps={transformVar.transforms ?? []}
            initialSample={rawSample}
            onClose={() => setEditingTransformId(null)}
            onSave={(steps) => {
              updateVariable(editingTransformId, {
                transforms: steps.length > 0 ? steps : undefined,
              });
              setEditingTransformId(null);
            }}
          />
        );
      })()}

      {scriptsOpen && (() => {
        const recordSample: Record<string, string> = {};
        if (activeRow) {
          activeRow.headers.forEach((header, i) => {
            recordSample[header] = activeRow.records[0]?.[i] ?? '';
          });
        } else {
          for (const v of variables) recordSample[v.name] = v.defaultValue;
        }
        const variableSample: Record<string, string> = {};
        for (const v of variables) variableSample[v.name] = valueOf(v.name) ?? '';
        return (
          <ScriptsDialog
            initialScripts={labelScripts}
            sampleRecord={recordSample}
            sampleVariables={variableSample}
            onClose={() => setScriptsOpen(false)}
            onSave={(scripts: DocumentScripts | undefined) => {
              setLabelConfig({ scripts });
              setScriptsOpen(false);
            }}
          />
        );
      })()}

      {editingCompositeId && (() => {
        const compositeVar = variables.find((v) => v.id === editingCompositeId);
        if (!compositeVar) return null;
        return (
          <CompositeTemplateDialog
            initialSegments={compositeVar.compositeSegments ?? []}
            variableNames={variables.map((v) => v.name)}
            previewValues={compositePreviewValues}
            onClose={() => setEditingCompositeId(null)}
            onSave={(segments) => {
              updateVariable(editingCompositeId, {
                compositeSegments: segments.length > 0 ? segments : undefined,
                ...(segments.length > 0 ? { kind: 'value', formula: '' } : {}),
              });
              setEditingCompositeId(null);
            }}
          />
        );
      })()}
    </div>
  );
}

interface RowProps {
  variable: Variable;
  bindings: number;
  source: VariableSource;
  boundHeader: string | undefined;
  /** Active-row cell for a bound variable; shown as the default field's
   *  placeholder. Undefined (unbound / no data) or empty falls back to the
   *  generic label. */
  boundCellValue: string | undefined;
  error?: string;
  /** Power-user flag: reveals the editable ^FN slot field. */
  showZpl: boolean;
  /** Frozen editor: inputs must not misreport a dead commit as a duplicate/range error. */
  disabled: boolean;
  tv: Translations['variables'];
  onChangeName: (next: string) => void;
  onChangeFnNumber: (next: number) => void;
  onChangeDefault: (next: string) => void;
  /** 打印时提示取值的一句话；空串表示打印时不再询问。 */
  onChangePrompt: (next: string) => void;
  /** `expr` computes the printed value from `formula` instead of cell/default. */
  onChangeKind: (next: 'value' | 'expr') => void;
  onChangeFormula: (next: string) => void;
  inputMode: FieldInputMode;
  columns: readonly string[];
  onChangeInputMode: (mode: FieldInputMode, column?: string) => void;
  onEditComposite: () => void;
  onEditTransforms: () => void;
  onClearComposite: () => void;
  vd: ReturnType<typeof variableDetailStrings>;
  /** The formula's value with the active row, for the row's result line. */
  formulaValue: string;
  fx: FormulaStrings;
  /** 手机抽屉：每个变量从紧凑行变成独立卡片，输入区放大到 44px。 */
  mobile?: boolean;
  onRequestDelete: () => void;
  /** Called when any input value diverges from the committed value so
   *  the panel can clear a stale rowError. Without this a duplicate-
   *  name rejection would linger after the user kept typing. */
  onDirtyChange: () => void;
}

function VariableRow({
  variable,
  bindings,
  source,
  boundHeader,
  boundCellValue,
  error,
  showZpl,
  tv,
  onChangeName,
  onChangeFnNumber,
  onChangeDefault,
  onChangePrompt,
  onChangeKind,
  onChangeFormula,
  inputMode,
  columns,
  onChangeInputMode,
  onEditComposite,
  onEditTransforms,
  onClearComposite,
  vd,
  formulaValue,
  fx,
  mobile = false,
  onRequestDelete,
  onDirtyChange,
  disabled,
}: RowProps) {
  // Mirror inputs locally so the user can transiently type invalid values
  // (empty name, mid-edit number) without the store snapping them back on
  // each keystroke. Commit on blur.
  const [name, setName] = useState(variable.name);
  const [fn, setFn] = useState(String(variable.fnNumber));
  const [def, setDef] = useState(variable.defaultValue);
  const [prompt, setPrompt] = useState(variable.prompt ?? '');
  const [formula, setFormula] = useState(variable.formula ?? '');
  const expr = variable.kind === 'expr';
  const hasComposite = (variable.compositeSegments?.length ?? 0) > 0;
  const formulaError = expr ? checkFormula(formula) : null;
  const formulaInputRef = useRef<HTMLInputElement>(null);
  const locale = useLabelStore((s) => s.locale);
  // Insert a date-function snippet at the caret, then keep the caret after it
  // and mark the mirror dirty so blur commits the new formula.
  const insertSnippet = (snippet: string) => {
    const input = formulaInputRef.current;
    const start = input?.selectionStart ?? formula.length;
    const end = input?.selectionEnd ?? formula.length;
    const next = formula.slice(0, start) + snippet + formula.slice(end);
    setFormula(next);
    onDirtyChange();
    requestAnimationFrame(() => {
      if (!input) return;
      const caret = start + snippet.length;
      input.focus();
      input.setSelectionRange(caret, caret);
    });
  };
  const asked = (variable.prompt ?? '') !== '';
  // Render-time adjust (the React derived-state pattern): an external store
  // update to this id (undo, file load, MCP push) must flow back into the
  // mirror, or a later blur would write the stale values over it.
  const [prevVar, setPrevVar] = useState(variable);
  if (prevVar !== variable) {
    setPrevVar(variable);
    setName(variable.name);
    setFn(String(variable.fnNumber));
    setDef(variable.defaultValue);
    setPrompt(variable.prompt ?? '');
    setFormula(variable.formula ?? '');
  }

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed === '' || trimmed === variable.name) {
      setName(variable.name);
      return;
    }
    onChangeName(trimmed);
  };

  const commitFn = () => {
    const n = parseInt(fn, 10);
    if (Number.isNaN(n) || n === variable.fnNumber) {
      setFn(String(variable.fnNumber));
      return;
    }
    onChangeFnNumber(n);
  };

  const commitDef = () => {
    if (def === variable.defaultValue) return;
    onChangeDefault(def);
  };

  const commitPrompt = () => {
    if (prompt === (variable.prompt ?? '')) {
      setPrompt(variable.prompt ?? '');
      return;
    }
    onChangePrompt(prompt);
  };

  const commitFormula = () => {
    if (formula === (variable.formula ?? '')) return;
    onChangeFormula(formula.trim());
  };

  return (
    <li className={mobile ? 'm-var-card' : 'flex flex-col gap-1.5'}>
      <div className="flex items-center gap-2">
        <input
          // Indigo = variable identity (matches the token chips); dimmed to
          // muted when the variable is placed nowhere in the label. The `!`
          // beats `text-text` from inputCls (same specificity, later in sheet).
          className={`${inputCls} flex-1 min-w-0 ${bindings === 0 ? "text-muted!" : "text-indigo!"}`}
          aria-label={tv.nameLabel}
          disabled={disabled}
          value={name}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setName(e.target.value);
            onDirtyChange();
          }}
          onBlur={commitName}
        />
        {/* ^FN slot is a ZPL low-level detail (auto-assigned otherwise); only
            the power-user flag reveals the editable field. */}
        {showZpl && (
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono text-[10px] text-muted/60">FN</span>
            <input
              type="number"
              min={FN_NUMBER_MIN}
              max={FN_NUMBER_MAX}
              className={`${inputCls} w-12`}
              aria-label={tv.fnLabel}
              disabled={disabled}
              value={fn}
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setFn(e.target.value);
                onDirtyChange();
              }}
              onBlur={commitFn}
            />
          </div>
        )}
        <button
          type="button"
          onClick={onEditComposite}
          disabled={disabled}
          aria-pressed={hasComposite}
          title={vd.compositeEdit}
          className={`shrink-0 px-1.5 py-1 rounded font-mono text-[10px] border transition-colors disabled:opacity-30 ${
            hasComposite
              ? 'bg-indigo/15 text-indigo border-indigo/40'
              : 'text-muted border-border hover:text-text hover:border-border-2'
          }`}
        >
          {vd.composite}
        </button>
        <button
          type="button"
          onClick={onEditTransforms}
          disabled={disabled}
          aria-pressed={(variable.transforms?.length ?? 0) > 0}
          title={vd.transformsEdit}
          className={`shrink-0 px-1.5 py-1 rounded font-mono text-[10px] border transition-colors disabled:opacity-30 ${
            (variable.transforms?.length ?? 0) > 0
              ? 'bg-indigo/15 text-indigo border-indigo/40'
              : 'text-muted border-border hover:text-text hover:border-border-2'
          }`}
        >
          {vd.transforms}
          {variable.transforms && variable.transforms.length > 0 ? `·${variable.transforms.length}` : ''}
        </button>
        <button
          type="button"
          onClick={() => {
            if (hasComposite) onClearComposite();
            onChangeKind(expr ? 'value' : 'expr');
          }}
          disabled={disabled}
          aria-pressed={expr && !hasComposite}
          aria-label={fx.toggleAria}
          title={fx.toggleAria}
          className={`shrink-0 px-1.5 py-1 rounded font-mono text-[10px] border transition-colors disabled:opacity-30 ${
            expr && !hasComposite
              ? 'bg-indigo/15 text-indigo border-indigo/40'
              : 'text-muted border-border hover:text-text hover:border-border-2'
          }`}
        >
          fx
        </button>
        <button
          onClick={onRequestDelete}
          disabled={disabled}
          aria-label={tv.removeAriaFmt.replace('{name}', variable.name)}
          className="p-1.5 rounded text-muted hover:text-amber-400 hover:bg-surface-2 transition-colors shrink-0"
        >
          <TrashIcon className="w-3.5 h-3.5" />
        </button>
      </div>
      {hasComposite ? (
        <div className="flex items-center gap-2 rounded border border-indigo/30 bg-indigo/5 px-2 py-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-text" title={formulaValue}>
            {formulaValue || '—'}
          </span>
          <button type="button" onClick={onEditComposite} disabled={disabled}
            className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted hover:text-text disabled:opacity-40">
            {vd.compositeEdit}
          </button>
          <button type="button" onClick={onClearComposite} disabled={disabled}
            className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted hover:text-amber-500 disabled:opacity-40">
            {vd.compositeClear}
          </button>
        </div>
      ) : expr ? (
        <div className="flex flex-col gap-1">
          <input
            ref={formulaInputRef}
            className={`${inputCls} font-mono ${formulaError ? 'border-amber-500/60' : ''}`}
            aria-label={fx.formulaLabel}
            disabled={disabled}
            placeholder={fx.formulaPlaceholder}
            value={formula}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              setFormula(e.target.value);
              onDirtyChange();
            }}
            onBlur={commitFormula}
          />
          <p className="font-mono text-[9px] text-muted/80 leading-snug">
            {formulaError
              ? fx.formulaError.replace('{error}', formulaError)
              : `${fx.formulaResult.replace('{value}', formulaValue)} · ${fx.formulaHint}`}
          </p>
          <DateFnPalette locale={locale} disabled={disabled} onInsert={insertSnippet} />
        </div>
      ) : (
        <input
          className={inputCls}
          aria-label={tv.defaultLabel}
          disabled={disabled}
          // Empty string (empty cell) is falsy, so it falls back to the generic
          // label; a whitespace-only cell is a real print value and stays shown.
          placeholder={boundCellValue || tv.defaultLabel}
          value={def}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setDef(e.target.value)}
          onBlur={commitDef}
        />
      )}
      {!expr && !hasComposite && (
        <input
          className={inputCls}
          aria-label={tv.promptLabel}
          disabled={disabled}
          placeholder={tv.promptLabel}
          maxLength={PROMPT_MAX_LENGTH}
          value={prompt}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setPrompt(e.target.value);
            onDirtyChange();
          }}
          onBlur={commitPrompt}
        />
      )}
      <div className="flex items-center gap-1.5">
        <span className="shrink-0 w-12 text-[9px] uppercase tracking-wider text-muted">{vd.inputMode}</span>
        <div className="inline-flex rounded border border-border overflow-hidden">
          {([
            ['constant', vd.modeConstant],
            ['manual', vd.modeManual],
            ['database', vd.modeDatabase],
          ] as const).map(([mode, label]) => {
            const unavailable = mode === 'database' && columns.length === 0;
            const active = inputMode === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled || unavailable}
                aria-pressed={active}
                title={unavailable ? vd.modeDatabaseUnavailable : label}
                onClick={() => onChangeInputMode(mode, mode === 'database' ? (boundHeader ?? columns[0]) : undefined)}
                className={`px-2 py-1 text-[10px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  active ? 'bg-indigo/15 text-indigo' : 'text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {inputMode === 'database' && columns.length > 0 && (
          <select
            aria-label={vd.column}
            className={`${inputCls} min-w-0 flex-1 text-[10px] py-1`}
            disabled={disabled}
            value={boundHeader ?? columns[0]}
            onChange={(e) => onChangeInputMode('database', e.target.value)}
          >
            {columns.map((column) => <option key={column} value={column}>{column}</option>)}
          </select>
        )}
      </div>
      <div className={`${mobile ? 'm-var-foot ' : ''}flex justify-between items-center font-mono text-[9px] uppercase tracking-wider text-muted gap-2`}>
        <span className={bindings === 0 ? 'opacity-60' : undefined}>
          {bindings === 0
            ? tv.noBindings
            : bindings === 1
              ? tv.bindingsSingular
              : tv.bindingsPluralFmt.replace('{n}', String(bindings))}
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {/* Length a «marker» of this variable reserves in builders/char
              counts (inherited from the default; live while typing). */}
          <Tooltip content={tv.inheritsLengthHint}>
            <span className={def.length === 0 ? 'opacity-60' : undefined}>
              {tv.inheritsLengthFmt.replace('{n}', String(def.length))}
            </span>
          </Tooltip>
          {asked && <span className="text-indigo">{tv.askedAtPrint}</span>}
          {/* getVariableSource returns 'default' when there is no dataset, so
              this hides the redundant default badge when nothing is loaded. */}
          {error ? (
            <span className="text-amber-400">{error}</span>
          ) : source !== 'default' ? (
            <VariableSourceBadge source={source} boundHeader={boundHeader} size="xs" showLabel />
          ) : null}
        </span>
      </div>
    </li>
  );
}

/** Build the delete-confirmation message from the parameterised locale
 *  templates. Lives outside the component so the locale format is a
 *  pure transformation, not a hook-bound side effect. */
function formatDeleteMessage(
  tv: Translations['variables'],
  name: string,
  count: number,
): string {
  const template = count === 0 ? tv.deleteUnboundFmt : tv.deleteBoundFmt;
  return template.replace('{name}', name).replace('{n}', String(count));
}

