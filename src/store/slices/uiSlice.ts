import type { StateCreator } from 'zustand';
import { defaultOutputChoice, type OutputChoice, type OutputSource } from '../../lib/outputChoice';
import type { Unit } from '@lwlabel/core/lib/units';
import type { ViewRotation } from '@lwlabel/core/registry/rotation';
import { fallbackTranslations, loadLocale, type LocaleCode, type Translations } from '../../locales';
import {
  detectLocale,
  detectInitialTheme,
} from '../labelStore.internals';
import type { LabelState } from '../labelStore';
import type { PrintWay } from '../../lib/printTarget';
import { defaultPaletteRows } from '../../registry/paletteTypes';
import { makeCredentialHydrator, setCredential } from '../../lib/credentialStore';
import { isDesktopShell } from '../../lib/platform';
import { normalizeServerUrl } from '../../lib/serverUrl';
import { generateMcpToken } from '../../lib/mcpServer';
import { currentObjects, selectEditorFrozen } from '../labelStore.selectors';
import { findObjectById, hasLockedAncestor } from '@lwlabel/core/types/Group';
import { getEntry } from '@lwlabel/core/registry';
import { NO_RULER_GUIDES, type RulerGuides } from '../../lib/rulerGuides';
import type { CloudLink } from '@lwlabel/core/lib/cloudSync';

import { newId } from "@lwlabel/core/lib/ids";

/** Credential-store account name for the MCP loopback bearer token. */
const MCP_TOKEN_CRED = 'mcp-server-token';

/** Fallback slot for systems without a working credential store: a token
 *  lost on reboot breaks wired-up client configs, which outweighs plaintext
 *  storage THERE. Cleared whenever a keychain write succeeds. */
const MCP_TOKEN_FALLBACK_LS = 'zpl-mcp-token-fallback';

function persistMcpToken(token: string): void {
  void setCredential(MCP_TOKEN_CRED, token)
    .then(() => localStorage.removeItem(MCP_TOKEN_FALLBACK_LS))
    .catch(() => localStorage.setItem(MCP_TOKEN_FALLBACK_LS, token));
}

export interface CanvasSettings {
  showGrid: boolean;
  snapEnabled: boolean;
  snapSizeMm: number;
  /** Object-to-object alignment snapping (guides). On by default; a held
   *  Ctrl/Cmd bypasses it per-gesture (move, resize, line reshape via the
   *  shared useSnapBypassRef), this switch disables it entirely. */
  smartSnapEnabled: boolean;
  selectionGuidesEnabled: boolean;
  zoom: number;
  unit: Unit;
  viewRotation: ViewRotation;
  /** Controls how bound variables render on the canvas.
   *  - 'preview': substitute the active CSV row's cell (falls back to
   *    defaultValue when no row data is available for the variable).
   *  - 'schema': render the placeholder `«variableName»` so the user
   *    sees the field structure regardless of data.
   *  Only meaningful while a `dataset` is loaded; the toolbar
   *  toggle is hidden otherwise. */
  dataRenderMode: 'preview' | 'schema';
  /** The navigator thumbnail in the canvas corner, for telling where you are
   *  on a zoomed-in label. On by default; collapses to a button when off. */
  showMinimap: boolean;
}

/** Starting zoom applied whenever a design file is opened. Fixed modes use a
 *  preset scale; 'fit' lets the canvas fit the label to the usable area. */
export type OpenZoomMode = '260' | '300' | '100' | 'fit';

export const OPEN_ZOOM_MODES: readonly OpenZoomMode[] = ['260', '300', '100', 'fit'];

export const DEFAULT_OPEN_ZOOM_MODE: OpenZoomMode = '260';

/** Canvas zoom (2.6 = 260%) for a fixed open-zoom mode. */
export function openZoomForMode(mode: Exclude<OpenZoomMode, 'fit'>): number {
  return mode === '300' ? 3 : mode === '100' ? 1 : 2.6;
}

/** The appearance the user picked. Green and blue are the light scheme with a
 *  tinted neutral ladder and their own accent; only `dark` is a dark scheme. */
export type ThemePreference = 'light' | 'dark' | 'green' | 'blue';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'green', 'blue'];

/** Every dark-scheme decision (canvas palette, toggles, dialogs) asks this, so a
 *  new light-family theme cannot silently inherit dark chrome. */
export const isDarkTheme = (theme: ThemePreference): boolean => theme === 'dark';

/** Which renderer the preview asks: the connected printer's own firmware via
 *  ^IS and ^HY on the desktop, or none, which leaves the canvas as the only view. */
export type PreviewProvider = 'printer' | 'none';

/** Tab IDs for the Printer Settings modal. Adding a tab is a one-line
 *  union extension plus the matching locale-key + content component. */
export type PrinterSettingsTab =
  | 'appSettings'
  | 'previewSettings'
  | 'printTarget'
  | 'mcpServer'
  | 'dataSources'
  | 'mediaFeed'
  | 'sensors'
  | 'interfaces'
  | 'rfid'
  | 'printQuality'
  | 'output'
  | 'clockTime'
  | 'encodingLanguage'
  | 'fonts'
  | 'storedFonts'
  | 'storedGraphics'
  | 'identity'
  | 'maintenance';

export type SidebarTab = 'properties' | 'layers' | 'variables' | 'fonts';

/** One favorites row: a single concrete object, identified by its
 *  {@link AddableEntry} id (a registry type or a preset id). `id` is the stable
 *  per-row key drag-reorder needs; `entryId` is the object it spawns/pins. */
export interface PaletteRow {
  id: string;
  entryId: string;
}
export type PaletteView = 'favorites' | 'flat';

/** What a ^FB block's resize handles edit: the wrap frame (blockWidth /
 *  line cap) or the glyphs (font width = stretch / height). Alt+drag flips
 *  it for one drag. Transient editor state; never stored in the design. */
export type BlockDragMode = 'frame' | 'glyph';

/** Reference frame for the "Align" section's toggle. 'selection' = the
 *  selection union bbox, 'key' = the last-selected object (selection order is
 *  preserved, so the key is the final entry of selectedIds). The "Align to
 *  label" section always uses the label rect and so is not part of this union.
 *  Transient editor tool state; never persisted (not in partialize). */
export type AlignSelectionRef = 'selection' | 'key';

export interface UiSlice {
  /** The user's language PREFERENCE (persisted). Can briefly differ from
   *  `loadedLocale` while a chunk loads, or longer when loading failed. */
  locale: LocaleCode;
  /** The locale whose dictionary is actually applied; set atomically with
   *  `translations`. Behavior keyed on language (dir/Intl) belongs here,
   *  not on the preference. */
  loadedLocale: LocaleCode;
  /** Loaded dictionary for `loadedLocale`; seeded with the bundled en
   *  fallback and swapped asynchronously by applyLocale. */
  translations: Translations;
  /** UI theme. Initial value seeded from prefers-color-scheme; once
   *  toggled the explicit choice persists. */
  theme: ThemePreference;
  /** The person's own LWLabel server, as typed and normalized (empty = the build
   *  default, if it has one). Persisted with the session, so every install can
   *  point at its own server without a rebuild. Not secret: the bearer token
   *  stays in the credential store. */
  serverUrl: string;
  previewProvider: PreviewProvider;
  canvasSettings: CanvasSettings;
  /** Default zoom option applied each time a design file is opened. Persisted. */
  openZoomMode: OpenZoomMode;
  /** Curated object-palette rows ({type, variant} instances, duplicates
   *  allowed) and the palette view mode. Persisted UI preferences, not
   *  undoable; default = one row per type at its default variant. */
  paletteRows: PaletteRow[];
  paletteView: PaletteView;
  /** Curation mode for the type-list: shows remove buttons + "add type" and
   *  turns the grip into a reorder handle (canvas-spawn drag is suspended).
   *  Transient editor state, not persisted. */
  paletteEditing: boolean;
  /** Power-user opt-in: show the emitted ZPL command next to each properties
   *  field. Persisted UI preference; default off so beginners aren't burdened. */
  showZplCommands: boolean;
  /** Keep LWLabel's ^FX metadata in exported ZPL so it reads back losslessly; off by default. */
  keepExportMetadata: boolean;
  /** User-remapped keyboard shortcuts, action -> "mod+shift+v"; empty = defaults. */
  shortcutOverrides: Record<string, string>;
  /** The first-run card over an empty canvas; hidden once the user says so. */
  welcomeDismissed: boolean;
  dismissWelcome: () => void;
  /** The first-run printer setup wizard has been completed or skipped; the
   *  automatic prompt never returns after that, but the wizard stays reachable
   *  from the welcome card and printer settings. */
  printerSetupDone: boolean;
  /** Whether the printer setup wizard modal is open (session-only). */
  printerSetupOpen: boolean;
  openPrinterSetup: () => void;
  closePrinterSetup: () => void;
  completePrinterSetup: () => void;
  /** The cloud template version this canvas mirrors; null when unlinked. */
  cloudLink: CloudLink | null;
  /** Point the canvas at a cloud version, or forget it with null. */
  setCloudLink: (link: CloudLink | null) => void;
  /** Bind (or clear, with "") one action; empty restores the default. */
  setShortcutBindings: (next: Record<string, string>) => void;
  /** Drop every override, restoring the default table. */
  resetShortcuts: () => void;
  /** Desktop-only opt-in for the local MCP loopback server. Off by default so
   *  no port opens unless the user asks; persisted like other prefs. */
  mcpServerEnabled: boolean;
  mcpServerPort: number;
  /** Bearer token for the loopback server, generated on first enable and reused
   *  so an MCP-client config the user already wired up keeps working. Held
   *  in the OS credential store, transient here. */
  mcpServerToken: string;
  /** Keychain hydrate happened (or a fresh token was generated/saved). */
  mcpServerTokenLoaded: boolean;
  /** Build capability from mcp_status: whether this build can spawn the MCP
   *  sidecar (false on web and sidecar-less releases). Stamped at boot;
   *  null until the first status lands. Transient. */
  mcpSidecarAvailable: boolean | null;

  /** Right-sidebar tab. Lives in the store so canvas interactions can
   *  drive the panel (e.g. double-click a text field). Transient; not
   *  in partialize so a reload resets to 'properties'. */
  sidebarTab: SidebarTab;
  /** Block resize-handle mode; see BlockDragMode. Transient. */
  blockDragMode: BlockDragMode;
  /** Canvas pick for the ^RS programming position: the printer-settings
   *  modal covers the canvas, so it steps aside for the duration and
   *  reopens on its RFID tab afterwards. Transient. */
  pickingRfidPosition: boolean;
  /** Reference for the "Align" section toggle; see AlignSelectionRef. Transient. */
  alignRef: AlignSelectionRef;
  /** Props the canvas shows over one object while a panel option is hovered, never committed. Transient. */
  propsPreview: { id: string; props: Record<string, unknown> } | null;
  /** Guides the user dragged out of the rulers, view chrome that does not print. */
  rulerGuides: RulerGuides;
  printerSettingsTab: PrinterSettingsTab | null;
  /** The template library drawer. Transient; it has nothing to restore. */
  templateLibraryOpen: boolean;
  /** The built-in industry starter browser. Transient. */
  starterLibraryOpen: boolean;
  /** The print-log drawer. Transient as well. */
  printJobsOpen: boolean;
  /** Result of the last successful first-article scan; only valid while its fingerprint matches the current expected values. */
  firstArticleVerified: { fingerprint: string; value: string; kind: string; label: string; at: number } | null;
  /** Operator-facing print station (large form + fixed print controls). Transient. */
  printStationOpen: boolean;
  /** First-article (首件) verification dialog. Transient. */
  firstArticleOpen: boolean;
  /** Cross-component trigger for the output dialog. `null` keeps it closed. */
  outputSource: OutputSource | null;
  /** Session memory only, so a restart begins neutral. */
  outputChoice: OutputChoice;
  /** Barcode object id whose GS1 content builder modal is open; null = closed. */
  gs1BuilderObjectId: string | null;
  /** Object id whose typed-content builder modal is open; null = closed.
   *  Shared by QR and DataMatrix (content is symbology-agnostic). */
  contentBuilderObjectId: string | null;
  /** Object id whose variable-builder modal is open; null = closed. The single
   *  content editor for bindable fields (variables/clock/serial tokens). */
  variableBuilderObjectId: string | null;
  /** One-shot focus request scoped to a single object. The nonce distinguishes
   *  repeated requests while one is pending. Transient. */
  editorFocusRequest: { id: string; nonce: number } | null;
  /** One-shot request to apply an open-file zoom strategy once the canvas has
   *  real dimensions (or immediately if already mounted). Transient. */
  openZoomRequest: { nonce: number; mode: OpenZoomMode } | null;

  setLocale: (locale: LocaleCode) => void;
  /** Single orchestration point for locale loading: fetch (cached) chunk,
   *  latest-wins guard, atomic translations+loadedLocale swap, failure log.
   *  Never rejects; consumed by setLocale and the main.tsx bootstrap. */
  applyLocale: (locale: LocaleCode) => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setPreviewProvider: (provider: PreviewProvider) => void;
  /** Point this install at a server of its own; empty restores the build
   *  default. Normalized here so callers may hand over raw input. */
  setServerUrl: (url: string) => void;
  /** Reset app preferences (theme, canvas, palette, power-user) to defaults.
   *  Keeps the current design and the chosen language. */
  resetSettings: () => void;
  setCanvasSettings: (settings: Partial<CanvasSettings>) => void;
  setOpenZoomMode: (mode: OpenZoomMode) => void;
  requestOpenZoomView: (mode: OpenZoomMode) => void;
  consumeOpenZoomRequest: (nonce: number) => void;
  /** Pin/unpin a favorites row by entry id (the search star toggle): adds a row
   *  when absent, removes the matching row(s) when present. */
  togglePaletteRow: (entryId: string) => void;
  removePaletteRow: (index: number) => void;
  /** Move the row with `activeId` to where `overId` sits (drag-reorder). */
  reorderPaletteRows: (activeId: string, overId: string) => void;
  setPaletteView: (view: PaletteView) => void;
  togglePaletteEditing: () => void;
  setShowZplCommands: (show: boolean) => void;
  setKeepExportMetadata: (on: boolean) => void;
  /** Persist the enable flag; generates a token on first enable so the section
   *  never starts the server tokenless. Does not start/stop the server itself
   *  (that side effect is orchestrated by the useMcpServer hook). */
  setMcpServerEnabled: (enabled: boolean) => void;
  setMcpServerPort: (port: number) => void;
  regenerateMcpToken: () => void;
  /** Load the token from the credential store (single-flight); migrates a
   *  token still sitting in the old localStorage persist on first run. */
  hydrateMcpToken: () => Promise<void>;
  /** The token every server start must use: hydrated, or freshly generated
   *  only when the store is KNOWN empty. */
  ensureMcpToken: () => Promise<string>;
  setMcpSidecarAvailable: (available: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setBlockDragMode: (mode: BlockDragMode) => void;
  startRfidPositionPick: () => void;
  endRfidPositionPick: () => void;
  setPropsPreview: (preview: { id: string; props: Record<string, unknown> } | null) => void;
  setRulerGuides: (guides: RulerGuides) => void;
  setAlignRef: (ref: AlignSelectionRef) => void;
  setPrinterSettingsTab: (tab: PrinterSettingsTab | null) => void;
  setTemplateLibraryOpen: (open: boolean) => void;
  setStarterLibraryOpen: (open: boolean) => void;
  setPrintJobsOpen: (open: boolean) => void;
  setPrintStationOpen: (open: boolean) => void;
  setFirstArticleOpen: (open: boolean) => void;
  setFirstArticleVerified: (verified: UiSlice["firstArticleVerified"]) => void;
  openOutput: (source: OutputSource) => void;
  closeOutput: () => void;
  setOutputChoice: (patch: Partial<OutputChoice>) => void;
  /** The one write of the chosen way: the sentinel and the print target cannot disagree about it. */
  chooseOutputWay: (way: PrintWay) => void;
  openGs1Builder: (objectId: string) => void;
  closeGs1Builder: () => void;
  openContentBuilder: (objectId: string) => void;
  closeContentBuilder: () => void;
  openVariableBuilder: (objectId: string) => void;
  closeVariableBuilder: () => void;
  /** Fire a focus request. Does NOT touch the sidebar tab; caller
   *  composes `setSidebarTab('properties')` when the request would
   *  otherwise land on an unmounted editor. */
  requestContentEditorFocus: (id: string) => void;
  consumeContentEditorFocus: (request: NonNullable<UiSlice['editorFocusRequest']>) => boolean;
  /** Selects `id`, shows Properties and requests focus for its content field. False when nothing can open. */
  openContentEditor: (id: string) => boolean;
}

/** Canvas defaults; shared by initial state and `resetSettings` so the two
 *  never drift. Note `resetSettings` deliberately preserves the live
 *  `zoom`/`viewRotation` from these defaults (see there). */
export const DEFAULT_CANVAS_SETTINGS: CanvasSettings = {
  showGrid: false,
  snapEnabled: false,
  snapSizeMm: 1,
  smartSnapEnabled: true,
  selectionGuidesEnabled: false,
  zoom: 1,
  unit: 'mm',
  viewRotation: 0,
  dataRenderMode: 'preview',
  // Off by default: the navigator covers the bottom-left of the canvas, which
  // is where objects get dragged and guides get picked. The toggle stays in the
  // corner, and the panel only draws once the user asks for it.
  showMinimap: false,
};

type UiPrefs = Pick<
  UiSlice,
  | 'theme'
  | 'previewProvider'
  | 'canvasSettings'
  | 'openZoomMode'
  | 'paletteRows'
  | 'paletteView'
  | 'paletteEditing'
  | 'showZplCommands'
  | 'keepExportMetadata'
  | 'shortcutOverrides'
  | 'welcomeDismissed'
  | 'cloudLink'
  | 'mcpServerEnabled'
  | 'mcpServerPort'
  | 'serverUrl'
>;

/** Default port for the MCP loopback server. High and IANA-unassigned, so it
 *  is unlikely to collide with a service already bound on the loopback. */
export const DEFAULT_MCP_PORT = 4923;

/** Defaults `resetSettings` restores. Shared with initial state so the `Pick`
 *  turns a forgotten entry into a compile error. Excludes `locale` (reset keeps
 *  the language). */
function defaultUiPrefs(): UiPrefs {
  return {
    theme: detectInitialTheme(),
    previewProvider: 'none',
    canvasSettings: { ...DEFAULT_CANVAS_SETTINGS },
    openZoomMode: DEFAULT_OPEN_ZOOM_MODE,
    paletteRows: defaultPaletteRows(),
    paletteView: 'flat',
    paletteEditing: false,
    showZplCommands: false,
    keepExportMetadata: false,
    shortcutOverrides: {},
    welcomeDismissed: false,
    cloudLink: null,
    mcpServerEnabled: false,
    mcpServerPort: DEFAULT_MCP_PORT,
    serverUrl: '',
  };
}

type DocumentUiReset = Pick<LabelState, 'mappingModalOpen' | 'connectWizardOpen' | 'printerSettingsTab' | 'templateLibraryOpen'
  | 'printJobsOpen'
  | 'printStationOpen'
  | 'firstArticleOpen'
  | 'firstArticleVerified'
  | 'pickingRfidPosition' | 'gs1BuilderObjectId' | 'contentBuilderObjectId' | 'variableBuilderObjectId' | 'propsPreview'>;

/** Reset by every writer that replaces the document: nothing here may outlive the document it was keyed to. */
export function resetDocumentUi(): DocumentUiReset {
  return {
    mappingModalOpen: false,
    connectWizardOpen: false,
    printerSettingsTab: null,
    templateLibraryOpen: false,
    printJobsOpen: false,
    printStationOpen: false,
    firstArticleOpen: false,
    firstArticleVerified: null,
    pickingRfidPosition: false,
    gs1BuilderObjectId: null,
    contentBuilderObjectId: null,
    variableBuilderObjectId: null,
    propsPreview: null,
  };
}

export const createUiSlice: StateCreator<LabelState, [], [], UiSlice> = (set, get) => ({
  locale: detectLocale(),
  loadedLocale: 'en',
  translations: fallbackTranslations,
  ...defaultUiPrefs(),
  // Keychain-held; a settings reset keeps it.
  mcpServerToken: '',
  mcpServerTokenLoaded: false,
  mcpSidecarAvailable: null,
  sidebarTab: 'properties',
  blockDragMode: 'frame',
  pickingRfidPosition: false,
  alignRef: 'selection',
  propsPreview: null,
  rulerGuides: NO_RULER_GUIDES,
  printerSettingsTab: null,
  printerSetupDone: false,
  printerSetupOpen: false,
  templateLibraryOpen: false,
  starterLibraryOpen: false,
  printJobsOpen: false,
  printStationOpen: false,
  firstArticleOpen: false,
  firstArticleVerified: null,
  outputSource: null,
  outputChoice: defaultOutputChoice(isDesktopShell),
  gs1BuilderObjectId: null,
  contentBuilderObjectId: null,
  variableBuilderObjectId: null,
  editorFocusRequest: null,
  openZoomRequest: null,

  setLocale: (locale) => {
    // Async swap: the previous language stays visible for the chunk's load
    // time; `locale` records the preference immediately.
    set({ locale });
    void get().applyLocale(locale);
  },
  applyLocale: async (locale) => {
    try {
      const translations = await loadLocale(locale);
      // Locale may have changed again meanwhile; only the latest wins.
      if (get().locale === locale) {
        set({ translations, loadedLocale: locale });
        // 标记页面语言：CJK 下表单标签不再拉字距（见 index.css 的 :lang 规则），
        // 读屏软件也据此选发音。
        if (typeof document !== 'undefined' && document.documentElement) {
          document.documentElement.lang = locale === 'zh-hans' ? 'zh-Hans' : locale === 'zh-hant' ? 'zh-Hant' : locale;
        }
      }
    } catch (err) {
      // Failed fetch (e.g. offline switch, broken deploy): the previous
      // dictionary stays active and loadedLocale keeps showing that.
      console.warn(`locale chunk for "${locale}" failed to load`, err);
    }
  },
  setTheme: (theme) => set({ theme }),
  // Tear down a live overlay on switch so one provider's render can't linger
  // while the toggle already names another.
  setPreviewProvider: (provider) => {
    set({ previewProvider: provider });
    get().exitPreviewMode();
  },
  setServerUrl: (url) => set({ serverUrl: normalizeServerUrl(url) }),
  // Scoped reset: prefs to defaults, design and language untouched. Not a
  // localStorage nuke, so it works the same in the browser and a Tauri build.
  // Keeps live view state (zoom/rotation): the fit-to-view is a one-shot at
  // mount, so resetting zoom would strand the canvas at 100% with no re-fit.
  resetSettings: () => {
    set((state) => {
      const prefs = defaultUiPrefs();
      return {
        ...prefs,
        canvasSettings: {
          ...prefs.canvasSettings,
          zoom: state.canvasSettings.zoom,
          viewRotation: state.canvasSettings.viewRotation,
        },
      };
    });
    // End any live preview so it doesn't linger after the reset.
    get().exitPreviewMode();
    // The MCP opt-in flip above is enough: mcpLifecycle follows the store and
    // stops the sidecar; a direct stop here would run outside its op chain.
  },
  setCanvasSettings: (settings) =>
    set((state) => ({ canvasSettings: { ...state.canvasSettings, ...settings } })),
  setOpenZoomMode: (openZoomMode) => set({ openZoomMode }),
  requestOpenZoomView: (mode) =>
    set((state) => ({
      openZoomRequest: { nonce: (state.openZoomRequest?.nonce ?? 0) + 1, mode },
    })),
  consumeOpenZoomRequest: (nonce) =>
    set((state) =>
      state.openZoomRequest?.nonce === nonce ? { openZoomRequest: null } : {},
    ),
  togglePaletteRow: (entryId) =>
    set((state) => {
      if (state.paletteRows.some((r) => r.entryId === entryId)) {
        return { paletteRows: state.paletteRows.filter((r) => r.entryId !== entryId) };
      }
      const id = `${entryId}-${newId().slice(0, 8)}`;
      return { paletteRows: [...state.paletteRows, { id, entryId }] };
    }),
  removePaletteRow: (index) =>
    set((state) => ({ paletteRows: state.paletteRows.filter((_, i) => i !== index) })),
  reorderPaletteRows: (activeId, overId) =>
    set((state) => {
      const from = state.paletteRows.findIndex((r) => r.id === activeId);
      const to = state.paletteRows.findIndex((r) => r.id === overId);
      if (from < 0 || to < 0 || from === to) return {};
      const rows = state.paletteRows.slice();
      const [moved] = rows.splice(from, 1);
      if (!moved) return {};
      rows.splice(to, 0, moved);
      return { paletteRows: rows };
    }),
  setPaletteView: (view) => set({ paletteView: view }),
  togglePaletteEditing: () => set((state) => ({ paletteEditing: !state.paletteEditing })),
  startRfidPositionPick: () => set({ pickingRfidPosition: true, printerSettingsTab: null }),
  endRfidPositionPick: () => set({ pickingRfidPosition: false, printerSettingsTab: 'rfid' }),
  setPropsPreview: (preview) => set({ propsPreview: preview }),
  setRulerGuides: (guides) => set({ rulerGuides: guides }),
  setShowZplCommands: (show) => set({ showZplCommands: show }),
  setKeepExportMetadata: (on) => set({ keepExportMetadata: on }),
  setShortcutBindings: (next) => set({ shortcutOverrides: { ...next } }),
  dismissWelcome: () => set({ welcomeDismissed: true }),
  openPrinterSetup: () => set({ printerSetupOpen: true }),
  closePrinterSetup: () => set({ printerSetupOpen: false }),
  completePrinterSetup: () => set({ printerSetupDone: true, printerSetupOpen: false }),
  setCloudLink: (link) => set({ cloudLink: link }),
  resetShortcuts: () => set({ shortcutOverrides: {} }),
  setMcpServerEnabled: (enabled) => set({ mcpServerEnabled: enabled }),
  setMcpServerPort: (port) => set({ mcpServerPort: port }),
  regenerateMcpToken: () => {
    // Same clobber guard as ensureMcpToken: unloaded = the hydrate FAILED, so
    // the user cannot see the stored token this would overwrite.
    if (!get().mcpServerTokenLoaded) return;
    const token = generateMcpToken();
    persistMcpToken(token);
    set({ mcpServerToken: token, mcpServerTokenLoaded: true });
  },
  ensureMcpToken: async () => {
    await get().hydrateMcpToken();
    const existing = get().mcpServerToken;
    if (existing) return existing;
    // Still unloaded = the read FAILED, not known-empty: minting now could
    // clobber the stored token wired-up client configs point at.
    if (!get().mcpServerTokenLoaded) throw new Error('credential store unavailable');
    const token = generateMcpToken();
    persistMcpToken(token);
    set({ mcpServerToken: token, mcpServerTokenLoaded: true });
    return token;
  },
  hydrateMcpToken: makeCredentialHydrator({
    credName: MCP_TOKEN_CRED,
    isLoaded: () => get().mcpServerTokenLoaded,
    onStored: (token) => {
      localStorage.removeItem(MCP_TOKEN_FALLBACK_LS);
      set({ mcpServerToken: token.trim(), mcpServerTokenLoaded: true });
    },
    onEmpty: () => {
      // Adopt the broken-store fallback or the pre-keychain persist (migration).
      const legacy = localStorage.getItem(MCP_TOKEN_FALLBACK_LS) ?? get().mcpServerToken;
      if (legacy) {
        persistMcpToken(legacy);
        set({ mcpServerToken: legacy, mcpServerTokenLoaded: true });
      } else {
        set({ mcpServerTokenLoaded: true });
      }
    },
    onError: () => {
      // The fallback slot is the truth on broken-store systems; without one
      // stay unloaded so a transient failure retries instead of minting.
      const fallback = localStorage.getItem(MCP_TOKEN_FALLBACK_LS);
      if (fallback) set({ mcpServerToken: fallback, mcpServerTokenLoaded: true });
    },
  }),
  setMcpSidecarAvailable: (available) => set({ mcpSidecarAvailable: available }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  setBlockDragMode: (mode) => set({ blockDragMode: mode }),
  setAlignRef: (ref) => set({ alignRef: ref }),
  // Opening or closing the dialog ends a pick: its capture layer must never
  // outlive the flow that started it.
  setPrinterSettingsTab: (tab) => set({ printerSettingsTab: tab, pickingRfidPosition: false }),
  setTemplateLibraryOpen: (open) => set({ templateLibraryOpen: open }),
  setStarterLibraryOpen: (open) => set({ starterLibraryOpen: open }),
  setPrintJobsOpen: (open) => set({ printJobsOpen: open }),
  setPrintStationOpen: (open) => set({ printStationOpen: open }),
  setFirstArticleOpen: (open) => set({ firstArticleOpen: open }),
  setFirstArticleVerified: (firstArticleVerified) => set({ firstArticleVerified }),
  openOutput: (source) => set({ outputSource: source }),
  closeOutput: () => set({ outputSource: null }),
  setOutputChoice: (patch) => set((state) => ({ outputChoice: { ...state.outputChoice, ...patch } })),
  chooseOutputWay: (way) =>
    set((state) => ({
      outputChoice: { ...state.outputChoice, printWay: way === "system" ? "system" : null },
      printTarget: way === "system" ? state.printTarget : { ...state.printTarget, transport: way },
    })),
  openGs1Builder: (objectId) => set({ gs1BuilderObjectId: objectId }),
  closeGs1Builder: () => set({ gs1BuilderObjectId: null }),
  openContentBuilder: (objectId) => set({ contentBuilderObjectId: objectId }),
  closeContentBuilder: () => set({ contentBuilderObjectId: null }),
  openVariableBuilder: (objectId) => set({ variableBuilderObjectId: objectId }),
  closeVariableBuilder: () => set({ variableBuilderObjectId: null }),
  requestContentEditorFocus: (id) =>
    set((state) => ({
      editorFocusRequest: {
        id,
        nonce: (state.editorFocusRequest?.nonce ?? 0) + 1,
      },
    })),
  consumeContentEditorFocus: (request) => {
    if (get().editorFocusRequest !== request) return false;
    set({ editorFocusRequest: null });
    return true;
  },
  openContentEditor: (id) => {
    const state = get();
    if (selectEditorFrozen(state)) return false;
    const objects = currentObjects(state);
    const obj = findObjectById(objects, id);
    if (!obj || obj.locked || hasLockedAncestor(objects, id)) return false;
    // The panels mount a content field for exactly the bindable types.
    if (!getEntry(obj.type)?.bindable) return false;
    // Selecting the leaf itself reaches a field inside a group.
    state.selectObjects([id]);
    state.setSidebarTab('properties');
    state.requestContentEditorFocus(id);
    return true;
  },
});
