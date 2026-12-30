import { labelMetaOf } from '@lwlabel/core/lib/zplLabelMeta';
import type { StateCreator } from 'zustand';
import { PER_LABEL_ZPL_FIELDS, DEFAULT_DPMM, type JmDensity, type LabelConfig, type StoredFormatDelivery } from '@lwlabel/core/types/LabelConfig';
import { recallWayIssue } from '@lwlabel/core/lib/storedFormat';
import type { Page } from '@lwlabel/core/types/Group';
import type { Variable, ColumnMapping } from '@lwlabel/core/types/Variable';
import type { DataSourceRef } from '@lwlabel/core/types/DataSource';
import type { PrintFormDefinition } from '@lwlabel/core/types/PrintForm';
import { forgetImport } from '../../lib/csvImport';
import { dropLegacyFontBindings } from '@lwlabel/core/lib/customFonts';
import { parseDesignFile, designFileErrors } from '@lwlabel/core/lib/designFile';
import { selectEditorFrozen, selectSourceEditDirty, selectSourceEditing } from '../labelStore.selectors';
import { endSourceSession } from './sourceEditSlice';
import { resetDocumentUi } from './uiSlice';
import { NO_RULER_GUIDES } from '../../lib/rulerGuides';
import { mergeSetupUploads, rebaseAppendedPageDensity, replaceImportLabel, type ZplImportResult } from '@lwlabel/core/lib/zplImportService';
import type { PrinterProfile } from '@lwlabel/core/types/PrinterProfile';
import { countChangedProfileSettings } from '@lwlabel/core/types/PrinterProfile';
import { applyProfilePatch } from './printerProfileSlice';
import { changedConfigKeys, configPatchAffectsEmit, type WithTemporal } from '../labelStore.internals';
import { dropPageOverlays } from '@lwlabel/core/lib/pageOverlay';
import { rescaleDesign, rescaleParamsFor } from '../../lib/densityRescale';
import { printCopiesOf, withLastPrintedQuantity } from '../../lib/printCopies';
import type { LabelState } from '../labelStore';

export interface LabelConfigSlice {
  label: LabelConfig;
  /** Patch the per-label config; undefined keys fall back to width/dpmm
   *  defaults at emit time. */
  setLabelConfig: (config: Partial<LabelConfig>) => void;
  /** Record last printed serial values per serial field (persisted in the
   *  template's `serialCounters`). Called after a successful print job. */
  commitSerialCounters: (updates: Record<string, number>) => void;
  /** Record reset-cycle bookkeeping per serial field after a successful print. */
  commitSerialResetStates: (updates: Record<string, { count?: number; day?: string }>) => void;
  /** Remember the copies a successful print actually sent. Saved with the
   *  label and restored as next time's print quantity. */
  commitLastPrintQuantity: (copies: number) => void;
  /** Forget the persisted resume counter for one serial field (counter reset). */
  resetSerialCounter: (fieldId: string) => void;
  /** Forget the persisted counters for several serial fields in one undo step. */
  resetSerialCounters: (fieldIds: readonly string[]) => void;
  /** Clear every PER_LABEL_ZPL_FIELDS override back to unset (printer default). */
  resetPerLabelConfig: () => void;
  /** Empty document on the same media: the label meta trio and the printer profile stay.
   *  Passing a partial label config starts a blank document on new media (the
   *  guided new-label dialog); job settings still fall back to printer defaults. */
  newDesign: (label?: Partial<LabelConfig>) => void;
  /** Atomic file-open: resets label, pages, currentPageIndex,
   *  selectedIds, variables, columnMapping, dataset in one set() so
   *  zundo records one undo step and no intermediate state leaks.
   *  Also clears the CSV-import module cache. */
  loadDesign: (
    label: LabelConfig,
    pages: Page[],
    variables?: Variable[],
    columnMapping?: ColumnMapping | null,
    dataSource?: DataSourceRef | null,
    printForm?: PrintFormDefinition | null,
  ) => void;
  /** Parse serialized design-file text and load it, routing a parse failure to
   *  userError; every text source (file open, MCP push) shares this path. False
   *  on a text that is no design file, so the MCP bridge can report it back. */
  loadDesignText: (text: string, opts?: { restoreLastPrintQuantity?: boolean }) => boolean;
  /** Lands imported pages and profile in one step, like opening a file.
   *  Null when refused, else what the profile merge changed. */
  applyZplImport: (input: ImportInput) => { fonts: number; graphics: number; settings: number } | null;
  /** Change print density and proportionally rescale every dot-valued field so
   *  the physical size is preserved (one undo step). `configPatch` stamps extra
   *  label fields with the same commit (a preset also carries the new size). */
  rescaleDensity: (toDpmm: number, configPatch?: Partial<LabelConfig>) => void;
  /** Switch the ^JM mode and rescale dots by the effective-density ratio so
   *  the physical size is preserved; a no-ratio switch (A vs unset) just sets. */
  rescaleJmDensity: (jmDensity: JmDensity | undefined) => void;
  /** ^DF of the current page, undefined stores nothing. The page overlay stays: export splices the head. */
  setPageStoredFormatPath: (path: string | undefined) => void;
  setPageStoredFormatDelivery: (way: StoredFormatDelivery | undefined) => void;
}

export interface ImportInput {
  mode: 'replace' | 'append';
  imported: { labelConfig: Partial<LabelConfig>; pages: Page[]; variables: Variable[]; batch?: ZplImportResult['batch'] };
  profile: Partial<PrinterProfile>;
}

/** Appended pages join the current label config, so the imported overlays and emit1dZJustify stay out.
 *  Flipping that gate would change how existing R fields grow. */
function appendPagesPatch(state: LabelState, pages: Page[]): Partial<LabelState> {
  if (pages.length === 0) return {};
  return { pages: [...state.pages, ...dropPageOverlays(pages)], currentPageIndex: state.pages.length, selectedIds: [] };
}

export const createLabelConfigSlice: StateCreator<LabelState, [], [], LabelConfigSlice> = (set, get, api) => ({
  label: { widthMm: 100, heightMm: 60, dpmm: DEFAULT_DPMM },

  setLabelConfig: (config) =>
    set((state) => (selectEditorFrozen(state) ? {} : labelConfigPatch(state, config))),

  commitSerialCounters: (updates) =>
    set((state) =>
      Object.keys(updates).length === 0
        ? {}
        : {
            label: {
              ...state.label,
              serialCounters: { ...(state.label.serialCounters ?? {}), ...updates },
            },
          },
    ),

  commitSerialResetStates: (updates) =>
    set((state) =>
      Object.keys(updates).length === 0
        ? {}
        : {
            label: {
              ...state.label,
              serialResetState: { ...(state.label.serialResetState ?? {}), ...updates },
            },
          },
    ),

  commitLastPrintQuantity: (copies) =>
    set((state) => {
      const quantity = printCopiesOf({ printQuantity: copies });
      if (state.label.lastPrintQuantity === quantity && printCopiesOf(state.label) === quantity) return {};
      return {
        label: {
          ...state.label,
          lastPrintQuantity: quantity,
          printQuantity: quantity > 1 ? quantity : undefined,
        },
      };
    }),

  resetSerialCounter: (fieldId) =>
    set((state) => {
      const counters = state.label.serialCounters;
      const resetStates = state.label.serialResetState;
      if (!counters?.[fieldId] && !resetStates?.[fieldId]) return {};
      const { [fieldId]: _removed, ...nextCounters } = counters ?? {};
      const { [fieldId]: _removedReset, ...nextReset } = resetStates ?? {};
      void _removed;
      void _removedReset;
      return {
        label: {
          ...state.label,
          serialCounters: Object.keys(nextCounters).length > 0 ? nextCounters : undefined,
          serialResetState: Object.keys(nextReset).length > 0 ? nextReset : undefined,
        },
      };
    }),

  resetSerialCounters: (fieldIds) =>
    set((state) => {
      const counters = state.label.serialCounters;
      const resetStates = state.label.serialResetState;
      if (!counters && !resetStates) return {};
      const drop = new Set(fieldIds);
      let changed = false;
      const next: Record<string, number> = {};
      for (const [id, value] of Object.entries(counters ?? {})) {
        if (drop.has(id)) changed = true;
        else next[id] = value;
      }
      const nextReset: Record<string, { count?: number; day?: string }> = {};
      for (const [id, value] of Object.entries(resetStates ?? {})) {
        if (drop.has(id)) changed = true;
        else nextReset[id] = value;
      }
      if (!changed) return {};
      return {
        label: {
          ...state.label,
          serialCounters: Object.keys(next).length > 0 ? next : undefined,
          serialResetState: Object.keys(nextReset).length > 0 ? nextReset : undefined,
        },
      };
    }),

  resetPerLabelConfig: () =>
    get().setLabelConfig(
      Object.fromEntries(PER_LABEL_ZPL_FIELDS.map((k) => [k, undefined])) as Partial<LabelConfig>,
    ),

  // Like the menu: only a source-edit session blocks; a preview is superseded by loadDesign.
  newDesign: (overrides) => {
    if (selectSourceEditing(get())) return;
    get().loadDesign(labelMetaOf({ ...get().label, ...overrides }), []);
  },

  loadDesign: (label, pages, variables, columnMapping, dataSource, printForm) => {
    // Stop any pending printer binding check from the displaced design and
    // clear its notice; loadDesignText re-applies the new file's binding after.
    get().applyDesignPrinter(null);
    // A document replacement supersedes any active preview; exit it and load,
    // rather than no-op under the lock (which silently dropped File>Open and
    // MCP open-draft pushes, error already cleared, with no feedback).
    get().exitPreviewMode();
    // Drop the prior design's CSV cache: the raw text in the module
    // cache belongs to that file, not the one being loaded.
    forgetImport();
    // Whole-document replace via the raw store setState, NOT the dirty-tracking
    // wrapped `set`: a loaded file's `dirty` flags are authoritative, so diffing
    // the incoming pages against the current document (stable ids survive a save)
    // would falsely stamp untouched objects dirty and break overlay replay.
    api.setState({
      // Scrub legacy path-less font bindings at the load boundary so no
      // component logic or extra undo step is needed.
      label: { ...label, customFonts: dropLegacyFontBindings(label.customFonts) },
      pages: pages.length > 0 ? pages : [{ objects: [] }],
      currentPageIndex: 0,
      selectedIds: [],
      variables: variables ?? [],
      columnMapping: columnMapping ?? null,
      dataset: null,
      datasetRowSelection: null,
      datasetRowCopies: null,
      datasetCopiesColumn: null,
      dataSourceRef: dataSource ?? null,
      printForm: printForm ?? null,
      printerNotice: null,
      runtimeAnswers: null,
      runtimeRowAnswers: null,
      runtimeStartSerial: null,
      // Replacing the document supersedes any in-flight dataset fetch.
      datasetFetchToken: get().datasetFetchToken + 1,
      ...resetDocumentUi(),
      // Guides belong to the displaced document. A source edit rewrites the same document and keeps them.
      rulerGuides: NO_RULER_GUIDES,
      // An open source buffer and a kept restore both belong to the displaced document.
      ...endSourceSession(),
      replacedDesign: null,
    });
    // A document replacement is not an undoable step back into the previous
    // file; clearing also prevents an undo from stranding the new design's
    // non-temporal dataSourceRef on the old document.
    (api as unknown as WithTemporal).temporal.getState().clear();
  },

  loadDesignText: (text, opts) => {
    const result = parseDesignFile(text);
    if (!result.ok) {
      get().setUserError(designFileErrors[result.error]);
      return false;
    }
    get().clearUserError();
    const loadedLabel = opts?.restoreLastPrintQuantity === false
      ? result.value.label
      : withLastPrintedQuantity(result.value.label);
    get().loadDesign(
      loadedLabel,
      result.value.pages,
      result.value.variables,
      result.value.columnMapping,
      result.value.dataSource,
      result.value.printForm,
    );
    // Restore the printer saved with the file (old .lw files have none and
    // keep the current selection). Local/USB checks are async and prompt when missing.
    get().applyDesignPrinter(result.value.printer ?? null);
    return true;
  },

  applyZplImport: ({ mode, imported, profile }) => {
    // A dirty buffer is unsaved work that exists nowhere else, so refusing beats destroying it.
    if (selectSourceEditDirty(get())) return null;
    get().exitPreviewMode();
    const merge = mergeSetupUploads(get().printerProfile, profile);
    const profilePatch = applyProfilePatch(get(), () => merge.patch);
    const settings = profilePatch ? countChangedProfileSettings(get().printerProfile, profilePatch.printerProfile) : 0;
    // A setup-only import lands only the profile: nothing replaces the document, nothing ends a session.
    if (imported.pages.length === 0) {
      if (profilePatch) set(profilePatch);
    } else if (mode === 'replace') {
      const nextLabel = replaceImportLabel(get().label, imported.labelConfig);
      // A replaced stream is a different design; the old design's last-print
      // count must not become its default quantity.
      delete nextLabel.lastPrintQuantity;
      get().loadDesign(nextLabel, imported.pages, imported.variables, imported.batch?.columnMapping);
      if (imported.batch) get().loadDataset(imported.batch.dataset);
      if (profilePatch) api.setState(profilePatch);
      // The profile and the rows belong to the same replacement as loadDesign, not to a step after it.
      (api as unknown as WithTemporal).temporal.getState().clear();
    } else {
      // The current config, variables and dataset all stay unchanged: recall rows belong to the template they came with.
      const ended = endSourceSession();
      set((state) => ({
        // The imported ^JM re-pins each page's density before the pages append.
        ...appendPagesPatch(state, rebaseAppendedPageDensity(imported.pages, imported.labelConfig.jmDensity, state.label.jmDensity)),
        ...(profilePatch ?? {}),
        ...ended,
      }));
    }
    return profilePatch ? { ...merge.changed, settings } : { fonts: 0, graphics: 0, settings: 0 };
  },

  rescaleDensity: (toDpmm, configPatch) =>
    set((state) => (selectEditorFrozen(state) ? {} : densityRescalePatch(state, toDpmm, configPatch))),

  rescaleJmDensity: (jmDensity) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const p = rescaleParamsFor({ kind: 'jm', toJm: jmDensity }, state.label);
      // A and none share the effective density but not the emitted bytes, so the patch still lands.
      if (p.fromEff === p.toEff) return labelConfigPatch(state, { jmDensity });
      const { pages, label } = rescaleDesign(state.pages, state.label, p.fromEff, p.toEff, p.patch, p.includeCalibrationFields);
      return { label, pages: dropPageOverlays(pages) };
    }),

  setPageStoredFormatPath: (path) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const renamed: Page[] = state.pages.map((p, i) => {
        if (i !== state.currentPageIndex || p.storedFormatPath === path) return p;
        const { storedFormatPath: _old, storedFormatDelivery: way, ...rest } = p;
        return path === undefined ? rest : { ...rest, ...(way === undefined ? {} : { storedFormatDelivery: way }), storedFormatPath: path };
      });
      // A delivery describes the name it was chosen for, so a name no recall can serve drops it.
      const pages = renamed.map((p) => {
        if (p.storedFormatDelivery === undefined || recallWayIssue(p, renamed) === undefined) return p;
        const { storedFormatDelivery: _way, ...rest } = p;
        return rest;
      });
      return pages.every((p, i) => p === state.pages[i]) ? {} : { pages };
    }),

  setPageStoredFormatDelivery: (way) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const pages = state.pages.map((p, i) => {
        if (i !== state.currentPageIndex || p.storedFormatDelivery === way) return p;
        if (way !== undefined && recallWayIssue(p, state.pages) !== undefined) return p;
        const { storedFormatDelivery: _old, ...rest } = p;
        return way === undefined ? rest : { ...rest, storedFormatDelivery: way };
      });
      return pages.every((p, i) => p === state.pages[i]) ? {} : { pages };
    }),
});

/** A config edit as a patch, so a caller can land it in a `set()` of its own. */
export function labelConfigPatch(state: LabelState, config: Partial<LabelConfig>): Partial<LabelState> {
  // A control may re-commit the value it shows, which must not become an undo step.
  if (changedConfigKeys(state.label, config).length === 0) return {};
  const label = { ...state.label, ...config };
  // An emit-affecting config edit invalidates each page overlay's verbatim config bytes.
  if (!configPatchAffectsEmit(state.label, config)) return { label };
  return { label, pages: dropPageOverlays(state.pages) };
}

/** A density change as a patch, with `configPatch` folded into the same step. */
export function densityRescalePatch(state: LabelState, toDpmm: number, configPatch?: Partial<LabelConfig>): Partial<LabelState> {
  if (toDpmm === state.label.dpmm) return configPatch === undefined ? {} : labelConfigPatch(state, configPatch);
  const p = rescaleParamsFor({ kind: 'dpmm', toDpmm, configPatch }, state.label);
  // Rescaled geometry invalidates the captured overlay bytes.
  const { pages, label } = rescaleDesign(state.pages, state.label, p.fromEff, p.toEff, p.patch, p.includeCalibrationFields);
  return { label, pages: dropPageOverlays(pages) };
}
