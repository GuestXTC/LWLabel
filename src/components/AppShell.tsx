import { createElement, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type SVGProps } from "react";
import { DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { makePaletteCollision } from "../dnd/collision";
import { ObjectPalette } from "./Palette/ObjectPalette";
import { PaletteViewToggle } from "./Palette/PaletteViewToggle";
import { PaletteEditToggle } from "./Palette/PaletteEditToggle";import { LabelCanvas } from "./Canvas/LabelCanvas";
import { Ribbon } from "./Ribbon";
import { MenuBar } from "./Chrome/MenuBar";
import { StatusBar } from "./Chrome/StatusBar";
import { DocumentTabs } from "./Documents/DocumentTabs";
import { getDocuments, newDocument, shouldShowCanvas, subscribeDocuments } from "../lib/documentTabs";
import { TitleBar } from "./Chrome/TitleBar";
import { WindowResizeHandles } from "./Chrome/WindowResizeHandles";
import { TextToolbar } from "./Chrome/TextToolbar";
import { SourceShadowSync } from "./SourceShadowSync";
import type { LabelCanvasHandle } from "./Canvas/LabelCanvas";
import { RightSidebar } from "./RightSidebar/RightSidebar";
import { HistoryDropdown } from "./History/HistoryDropdown";
import { ZPLOutput } from "./Output/ZPLOutput";
import { ZplImportModal } from "./Output/ZplImportModal";
import { VariableMappingModal } from "./Variables/VariableMappingModal";
import { ConnectDataWizard } from "./Variables/ConnectDataWizard";
import { CsvImportConfirmDialog } from "./Variables/CsvImportConfirmDialog";
import { OutputDialog } from "./Output/OutputDialog";
import { PrintStationModal } from "./PrintStation/PrintStationModal";
import { FirstArticleDialog } from "./PrintStation/FirstArticleDialog";
import { printStationStrings } from "../locales/printStationStrings";
import { firstArticleStrings } from "../locales/firstArticleStrings";
import {
  DropdownMenu,
  DropdownItem,
  DropdownSeparator,
} from "./ui/DropdownMenu";
import { GitHubIcon } from "./ui/GitHubIcon";
import { Tooltip } from "./ui/Tooltip";
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ArrowUpTrayIcon,
  ArrowDownTrayIcon,
  DocumentPlusIcon,
  DocumentDuplicateIcon,
  FolderOpenIcon,
  DocumentArrowDownIcon,
  TableCellsIcon,
  PrinterIcon,
  Cog6ToothIcon,
  XMarkIcon,
  SunIcon,
  MoonIcon,
  GlobeAltIcon,
} from "@heroicons/react/16/solid";
import { useLabelStore, useHistory, selectEffectivePreviewProvider, selectEditorFrozen, selectSourceEditing, selectSourceEditDirty, selectDocumentEmits } from "../store/labelStore";
import { isDarkTheme } from "../store/slices/uiSlice";
import { datasetTimestamp } from "@lwlabel/core/types/DataSource";
import { isCurrentDataContext, settleDatasetReplace } from "../store/datasetActions";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { formatTemplate } from "../lib/formatTemplate";
import { buildMenuModel, type MenuFlags, type MenuItemId } from "../lib/menuModel";
import { NativeMenuBridge } from "./NativeMenuBridge";
import type { MenuHandlers } from "../hooks/useNativeMenu";
import { isDesktopShell, isMacDesktop } from "../lib/platform";
import { acceptAttr, DESIGN_OPEN_FILTER, CSV_FILTER } from "../lib/fileDialogs";
import { openExternal, REPO_URL } from "../lib/openExternal";
import { PdfExportDialog } from "./Output/PdfExportDialog";
import { usePdfExport } from "../hooks/usePdfExport";
import { PrinterSettingsModal } from "./PrinterSettings/PrinterSettingsModal";
import { AiAssistantModal } from "./Ai/AiAssistantModal";
import { LegacyRestoreModal } from "./Ai/LegacyRestoreModal";
import { TemplateLibraryModal } from "./Templates/TemplateLibraryModal";
import { industryStrings } from "../locales/industryStrings";
import { IndustryCodesModal } from "./Barcode/IndustryCodesModal";
import { WorkbenchModal } from "./Workbench/WorkbenchModal";
import { StarterLibraryModal } from "./Templates/StarterLibraryModal";
import { WelcomeCard } from "./Welcome/WelcomeCard";
import { PrinterSetupWizard } from "./Welcome/PrinterSetupWizard";
import { EmptyWorkspace } from "./Welcome/EmptyWorkspace";
import { printReach } from "../lib/printReach";
import { NewLabelWizard } from "./Welcome/NewLabelWizard";
import { PrintJobsPanel } from "./PrintJobs/PrintJobsPanel";
import { Gs1ContentModal } from "./Barcode/Gs1ContentModal";
import { ContentBuilderModal } from "./Barcode/ContentBuilderModal";
import { VariableBuilderModal } from "./Properties/VariableBuilderModal";
import { mmToUnit } from "@lwlabel/core/lib/units";
import { localeOptions } from "../locales";
import { useT } from "../hooks/useT";
import { useAutosaveRecovery } from "../hooks/useAutosaveRecovery";
import { useEnsureSystemFonts } from "../hooks/useEnsureSystemFonts";
import { autosaveStrings } from "../locales/autosaveStrings";
import { useChrome } from "../hooks/useChrome";
import { kbd } from "../lib/kbd";
import { useGlobalShortcuts } from "../hooks/useGlobalShortcuts";
import { useDesignFileActions } from "../hooks/useDesignFileActions";
import { useOpenDesignFromOs } from "../hooks/useOpenDesignFromOs";
import { useMcpBridge } from "../hooks/useMcpBridge";
import { useWpsBridge } from "../hooks/useWpsBridge";
import { useCsvImportActions } from "../hooks/useCsvImportActions";
import { useZplImportExport } from "../hooks/useZplImportExport";
import { useOutputPanel, OUTPUT_DEFAULT_H } from "../hooks/useOutputPanel";
import { useCollapsiblePanel } from "../hooks/useCollapsiblePanel";
import { PaneToggle } from "./ui/PaneToggle";
import { useIsMobile } from "../hooks/useIsMobile";
import { MobileLayout, type MobileMenuSection } from "./Mobile/MobileLayout";
import { MobileObjectPalette } from "./Mobile/MobileObjectPalette";

/** Icons per menu item id, shared by both surfaces: the DOM dropdown renders
 *  them as components, the native menu rasterizes them (useNativeMenu). */
const MENU_ICONS: Partial<Record<MenuItemId, ComponentType<SVGProps<SVGSVGElement>>>> = {
  new: DocumentPlusIcon,
  addPage: DocumentDuplicateIcon,
  importZpl: ArrowUpTrayIcon,
  settings: Cog6ToothIcon,
  exportZpl: ArrowDownTrayIcon,
  exportBatch: ArrowDownTrayIcon,
  openDesign: FolderOpenIcon,
  saveDesign: DocumentArrowDownIcon,
  saveDesignAs: DocumentArrowDownIcon,
  importCsv: TableCellsIcon,
  connectData: TableCellsIcon,
  output: PrinterIcon,
  undo: ArrowUturnLeftIcon,
  redo: ArrowUturnRightIcon,
  github: GitHubIcon,
};

/** 手机端菜单行的图标：按 id 取组件再渲染，省去在 map 里手搓 createElement。 */
function MenuIcon({ id }: { id: MenuItemId }) {
  const Icon = MENU_ICONS[id];
  return Icon ? <Icon /> : null;
}
export function AppShell() {
  const t = useT();
  const c = useChrome();
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const selectObject = useLabelStore((s) => s.selectObject);
  const addPage = useLabelStore((s) => s.addPage);
  const setPrinterSettingsTab = useLabelStore((s) => s.setPrinterSettingsTab);
  const setTemplateLibraryOpen = useLabelStore((s) => s.setTemplateLibraryOpen);
  const setStarterLibraryOpen = useLabelStore((s) => s.setStarterLibraryOpen);
  const setPrintJobsOpen = useLabelStore((s) => s.setPrintJobsOpen);
  const setPrintStationOpen = useLabelStore((s) => s.setPrintStationOpen);
  const setFirstArticleOpen = useLabelStore((s) => s.setFirstArticleOpen);
  const theme = useLabelStore((s) => s.theme);
  const setTheme = useLabelStore((s) => s.setTheme);
  // The header toggle moves between the dark scheme and light; green and blue
  // sit on the light side, so the switch leaves them for dark, not for light.
  const darkTheme = isDarkTheme(theme);
  const locale = useLabelStore((s) => s.locale);
  const setLocale = useLabelStore((s) => s.setLocale);
  // Crash-recovery snapshot of the previous run, offered once at startup.
  const autosave = useAutosaveRecovery();
  // 设计里引用的本机系统字体（如微软雅黑）在重启后按需重新载入，画布才不会退回默认字体。
  useEnsureSystemFonts();
  const autosaveText = autosaveStrings(locale);
  const userError = useLabelStore((s) => s.userError);
  const clearUserError = useLabelStore((s) => s.clearUserError);
  const printerNotice = useLabelStore((s) => s.printerNotice);
  const dismissPrinterNotice = useLabelStore((s) => s.dismissPrinterNotice);
  const replacedDesign = useLabelStore((s) => s.replacedDesign);
  const restoreReplacedDesign = useLabelStore((s) => s.restoreReplacedDesign);
  const dismissReplacedDesign = useLabelStore((s) => s.dismissReplacedDesign);
  const sourceEditDirty = useLabelStore(selectSourceEditDirty);
  const renderer = useLabelStore(selectEffectivePreviewProvider);
  const pageCount = useLabelStore((s) => s.pages.length);
  const checkForAppUpdate = useLabelStore((s) => s.checkForAppUpdate);
  const appUpdate = useLabelStore((s) => s.appUpdate);
  const installAppUpdate = useLabelStore((s) => s.installAppUpdate);
  const dismissAppUpdate = useLabelStore((s) => s.dismissAppUpdate);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null);
  const quitApp = useLabelStore((s) => s.quitApp);

  // 启动后静默查一次更新：有新版本时在后台自动下载，下载完成后给出安装提示；
  // 无更新/检查失败都不在界面上打扰。
  useEffect(() => {
    void checkForAppUpdate();
  }, [checkForAppUpdate]);

  // Bridge the theme preference to <html data-theme> so the CSS variables in
  // index.css pick it up.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  const { undo, redo, pastStates, futureStates } = useHistory();
  const canvasSettings = useLabelStore((s) => s.canvasSettings);
  const setCanvasSettings = useLabelStore((s) => s.setCanvasSettings);
  const { showGrid, snapEnabled, snapSizeMm, smartSnapEnabled, selectionGuidesEnabled, unit } = canvasSettings;

  // A frozen editor no-ops undo/redo (see useHistory); reflect that on the
  // buttons so they aren't enabled-but-dead, matching the gated history dropdown.
  const editorFrozen = useLabelStore(selectEditorFrozen);
  const canUndo = pastStates.length > 0 && !editorFrozen;
  const canRedo = futureStates.length > 0 && !editorFrozen;
  const hasObjects = pages.some((p) => p.objects.length > 0);
  const documentState = useSyncExternalStore(subscribeDocuments, getDocuments, getDocuments);
  // 0 个标签且画布也是空的：这是“未打开标签”，不是一张待编辑的空白纸。
  // 保留启动时从本地存储恢复出对象但尚未登记标签的旧状态，避免恢复内容被藏掉。
  const showCanvas = shouldShowCanvas(documentState.tabs.length, hasObjects);
  const welcomeDismissed = useLabelStore((s) => s.welcomeDismissed);
  const dismissWelcome = useLabelStore((s) => s.dismissWelcome);
  const printerSetupOpen = useLabelStore((s) => s.printerSetupOpen);
  const openPrinterSetup = useLabelStore((s) => s.openPrinterSetup);
  // Fresh desktop installs (and existing installs updating with no printer
  // configured yet) get the printer wizard once; skipping or finishing it is
  // remembered, and the welcome card and printer settings keep a manual entry.
  const printerPrompted = useRef(false);
  useEffect(() => {
    if (printerPrompted.current) return;
    printerPrompted.current = true;
    if (!printReach.desktop) return;
    const st = useLabelStore.getState();
    if (st.printerSetupDone || st.printTarget.localPrinter) return;
    st.openPrinterSetup();
  }, []);
  const documentEmits = useLabelStore(selectDocumentEmits);
  const sourceEditing = useLabelStore(selectSourceEditing);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  const paletteEditing = useLabelStore((s) => s.paletteEditing);
  const collisionDetection = makePaletteCollision(paletteEditing);

  useGlobalShortcuts();
  useMcpBridge();
  // 双击 .prn 打开（首次启动带参数 / 已运行时由单实例事件转发）。
  useOpenDesignFromOs();
  const { handleNew, handleSave, handleSaveAs, handleOpen, handleLoad, loadInputRef } = useDesignFileActions();
  const {
    csvInputRef,
    handleCsvImport,
    openCsvPicker,
    pendingImport,
    confirmPendingImport,
    cancelPendingImport,
  } = useCsvImportActions();
  const mappingModalOpen = useLabelStore((s) => s.mappingModalOpen);
  const connectWizardOpen = useLabelStore((s) => s.connectWizardOpen);
  const openConnectWizard = useLabelStore((s) => s.openConnectWizard);
  const pendingDatasetReplace = useLabelStore((s) => s.pendingDatasetReplace);
  const datasetFetchToken = useLabelStore((s) => s.datasetFetchToken);
  // A context bump while the replace confirm is open (doc swap, foreign load)
  // supersedes it; drop actively so the deferred fetch promise settles instead
  // of leaking behind the hidden dialog.
  useEffect(() => {
    if (pendingDatasetReplace && pendingDatasetReplace.token !== datasetFetchToken) {
      settleDatasetReplace(false);
    }
  }, [pendingDatasetReplace, datasetFetchToken]);
  const closeMappingModal = useLabelStore((s) => s.closeMappingModal);
  // Remount the mapping modal when the dataset changes (e.g. importing from its
  // own empty state) so its open-time draft re-seeds with the new data. The
  // timestamp is unique per import/fetch, so it also catches re-loading the
  // same file or table (which a name key would miss).
  const datasetKey = useLabelStore((s) => s.dataset && datasetTimestamp(s.dataset.source));
  // Imperative handle to the canvas: live render bboxes for the properties panel and the label capture for print and PDF.
  const canvasRef = useRef<LabelCanvasHandle>(null);
  // WPS add-in bridge: requests forwarded by the Rust loopback server print through this canvas.
  useWpsBridge(canvasRef);
  // Stable, so the print preview re-shoots only when the drawing itself changed
  // rather than on every render of this shell.
  const capturePreview = useCallback(async () => (await canvasRef.current?.captureLabel()) ?? null, []);
  const { progress: pdfProgress, exportPdf, exportBatchPdf, cancel: cancelPdfExport } = usePdfExport(canvasRef);
  const {
    showZplImport,
    openZplImport,
    closeZplImport,
    outputSource,
    openOutput,
    closeOutput,
    currentZpl,
    handleDownload,
    handleExportBatch,
    canBatchExport,
    batchRowCount,
    handlePrint,
    handlePrintTspl,
    handlePrintChannel,
    handleExportPng,
  } = useZplImportExport(canvasRef);
  // The panel may grow until the main row has no height left.
  const mainRowRef = useRef<HTMLDivElement>(null);
  const outputPanel = useOutputPanel(OUTPUT_DEFAULT_H, sourceEditing, () => mainRowRef.current?.getBoundingClientRect().top ?? 0);
  const leftPanel = useCollapsiblePanel("zpl-panel-left");
  const rightPanel = useCollapsiblePanel("zpl-panel-right");
  // 组件库面板：默认展开，标题栏右侧的箭头可随时收起，收起后左侧留一条窄条再点开。
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [legacyRestoreOpen, setLegacyRestoreOpen] = useState(false);
  const [newLabelWizardOpen, setNewLabelWizardOpen] = useState(false);
  const [industryCodesOpen, setIndustryCodesOpen] = useState(false);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const setSidebarTab = useLabelStore((s) => s.setSidebarTab);

  // One menu model for both surfaces: the DOM dropdown in the web header, and the native OS menu on
  // the desktop, where the header row is not rendered at all.
  const menuFlags: MenuFlags = {
    hasObjects,
    documentEmits,
    sourceEditing,
    editorFrozen,
    canBatchExport,
    batchRowCount,
    connectDataWizard: isDesktopShell,
    canBatchPdf: renderer !== "none",
    pdfCurrentPageOnly: renderer === "none" && pageCount > 1,
    canUndo,
    canRedo,
    // On macOS quit lives in the app submenu (Cmd+Q), not the File section.
    includeQuit: isDesktopShell && !isMacDesktop,
  };
  const printStationLabel = printStationStrings(locale).menuLabel;
  const firstArticleLabel = firstArticleStrings(locale).menuLabel;
  const industryCodesLabel = industryStrings(locale).menuLabel;
  const menuModel = buildMenuModel(t, menuFlags, printStationLabel, firstArticleLabel);
  const menuHandlers: MenuHandlers = {
    new: handleNew,
    addPage,
    importZpl: openZplImport,
    settings: () => setPrinterSettingsTab("appSettings"),
    exportZpl: handleDownload,
    exportBatch: handleExportBatch,
    openDesign: handleOpen,
    saveDesign: handleSave,
    saveDesignAs: handleSaveAs,
    templateLibrary: () => setTemplateLibraryOpen(true),
    printJobs: () => setPrintJobsOpen(true),
    importCsv: openCsvPicker,
    connectData: openConnectWizard,
    output: openOutput,
    printStation: () => setPrintStationOpen(true),
    firstArticle: () => setFirstArticleOpen(true),
    undo: () => undo(),
    redo: () => redo(),
    github: () => openExternal(REPO_URL),
    // Desktop-only item (includeQuit); never reached on web.
    quit: () => void quitApp(),
  };

  // 手机端：同一套动作，摊平成「文件 / 编辑 / 其余」三组竖排菜单。
  const mobileMenuSections: MobileMenuSection[] = [
    {
      key: "file",
      items: menuModel.file.flat().map((item) => ({
        id: item.id,
        label: item.label,
        icon: <MenuIcon id={item.id} />,
        disabled: !item.enabled,
        onSelect: menuHandlers[item.id],
      })),
    },
    {
      key: "templates",
      items: [
        {
          id: "starterLibrary",
          label: t.app.starterLibrary,
          onSelect: () => setStarterLibraryOpen(true),
        },
        {
          id: "industryCodes",
          label: industryCodesLabel,
          onSelect: () => setIndustryCodesOpen(true),
        },
        {
          id: "workbenchFeatures",
          label: "扩展功能工作台",
          onSelect: () => setWorkbenchOpen(true),
        },
      ],
    },
    {
      key: "settings",
      items: [
        {
          id: "theme",
          label: darkTheme ? t.app.themeLight : t.app.themeDark,
          icon: darkTheme ? createElement(SunIcon) : createElement(MoonIcon),
          onSelect: () => setTheme(darkTheme ? "light" : "dark"),
        },
        {
          id: "github",
          label: "GitHub",
          icon: createElement(GitHubIcon),
          onSelect: () => void openExternal(REPO_URL),
        },
      ],
    },
    {
      key: "language",
      items: localeOptions().slice(0, 6).map(({ value, label }) => ({
        id: `locale-${value}`,
        label: value === locale ? `${label} ✓` : label,
        onSelect: () => setLocale(value),
      })),
    },
  ];

  const isMobile = useIsMobile();
  const selectedCount = useLabelStore((s) => s.selectedIds.length);

  // 顶部通知条：桌面与手机共用同一份 JSX，避免两套文案漂移。
  const renderNotices = () => (
    <>
      {autosave.pending && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-accent-dim border-b border-border font-mono text-[10px] text-text">
          <Tooltip content={autosaveText.hint}>
            <span className="flex-1">
              {formatTemplate(autosaveText.foundFmt, {
                time: new Date(autosave.pending.savedAt).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                n: String(autosave.pending.objects),
              })}
            </span>
          </Tooltip>
          <button
            onClick={autosave.restore}
            className="shrink-0 px-2 py-0.5 rounded bg-accent text-bg hover:opacity-90 transition-opacity"
          >
            {autosaveText.restore}
          </button>
          <button
            onClick={autosave.discard}
            className="shrink-0 px-2 py-0.5 rounded border border-border text-muted hover:text-text transition-colors"
          >
            {autosaveText.discard}
          </button>
        </div>
      )}
      {printerNotice && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-warning/10 border-b border-warning/40 font-mono text-[10px] text-warning">
          <span className="flex-1">{formatTemplate(t.app.printerMissingFmt, { name: printerNotice })}</span>
          <button
            onClick={dismissPrinterNotice}
            className="text-warning/70 hover:text-warning transition-colors"
            aria-label={t.app.dismiss}
          >
            <XMarkIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {replacedDesign && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-warning/10 border-b border-warning/40 font-mono text-[10px] text-warning">
          <span className="flex-1">
            {formatTemplate(replacedDesign.source === 'agent' ? t.app.replacedByAgentFmt : t.app.restoredFromAgentFmt, { n: String(replacedDesign.objects) })}
          </span>
          <Tooltip content={sourceEditDirty ? t.printerSettings.frozenHint : undefined}>
            <button
              onClick={restoreReplacedDesign}
              disabled={sourceEditDirty}
              className="text-warning hover:text-text disabled:opacity-40 transition-colors shrink-0"
            >
              {replacedDesign.source === 'agent' ? t.app.restoreReplaced : t.app.restoreAgentDesign}
            </button>
          </Tooltip>
          <button
            onClick={dismissReplacedDesign}
            className="text-warning/70 hover:text-warning transition-colors"
            aria-label={t.app.dismiss}
          >
            <XMarkIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {appUpdate.phase === 'ready' && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-accent-dim border-b border-border font-mono text-[10px] text-text">
          <span className="flex-1">
            {formatTemplate(c.updNewFmt, { version: appUpdate.version })} — {c.hintInstalled}
          </span>
          <button
            onClick={() => void installAppUpdate()}
            className="shrink-0 px-2 py-0.5 rounded bg-accent text-bg hover:opacity-90 transition-opacity"
          >
            {t.app.updateInstall}
          </button>
          <button
            onClick={dismissAppUpdate}
            className="shrink-0 text-muted hover:text-text transition-colors"
            aria-label={t.app.dismiss}
          >
            <XMarkIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {userError && (
        <div className="shrink-0 flex items-center gap-3 px-4 py-2 bg-red-950/40 border-b border-red-800/50 font-mono text-[10px] text-red-300">
          <span className="flex-1">{userError.message}</span>
          {userError.retryExport && (
            <button
              onClick={handleDownload}
              className="flex items-center gap-1 text-red-300 hover:text-red-100 transition-colors shrink-0"
            >
              <ArrowDownTrayIcon className="w-3.5 h-3.5" />
              {t.app.exportZpl}
            </button>
          )}
          <button
            onClick={clearUserError}
            className="text-red-400 hover:text-red-200 transition-colors"
            aria-label={t.app.dismiss}
          >
            <XMarkIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );

  // 对话框层：桌面与手机共用；手机端挂在 MobileLayout 之外。
  const overlays = (
    <>
      {appUpdate.phase === 'ready' && dismissedUpdateVersion !== appUpdate.version && (
        <ConfirmDialog
          message={`${formatTemplate(c.updNewFmt, { version: appUpdate.version })} — ${c.hintInstalled}`}
          confirmLabel={t.app.updateInstall}
          cancelLabel={t.app.dismiss}
          onConfirm={() => {
            setDismissedUpdateVersion(appUpdate.version);
            void installAppUpdate();
          }}
          onCancel={() => setDismissedUpdateVersion(appUpdate.version)}
        />
      )}
      {showZplImport && <ZplImportModal onClose={closeZplImport} />}
      {mappingModalOpen && !connectWizardOpen && (
        <VariableMappingModal
          key={datasetKey ?? "none"}
          onClose={closeMappingModal}
          onImportCsv={openCsvPicker}
        />
      )}
      {connectWizardOpen && <ConnectDataWizard />}
      {/* Token gate: a doc/context swap leaves the local pending state stale, so
          hide the dialog rather than let it hover over the new document. */}
      {pendingImport && isCurrentDataContext(pendingImport.token) && (
        <CsvImportConfirmDialog
          pending={pendingImport}
          onConfirm={confirmPendingImport}
          onCancel={cancelPendingImport}
        />
      )}
      {/* Replace confirm for fetched sources (excel/db); same token gate as the
          sibling pending dialogs, and settleDatasetReplace re-checks on click. */}
      {pendingDatasetReplace && isCurrentDataContext(pendingDatasetReplace.token) && (
        <ConfirmDialog
          message={formatTemplate(t.variables.csvReplaceCsvBodyFmt, {
            old: pendingDatasetReplace.oldName,
            new: pendingDatasetReplace.newName,
          })}
          confirmLabel={t.variables.csvReplaceAction}
          cancelLabel={t.variables.cancel}
          onConfirm={() => settleDatasetReplace(true)}
          onCancel={() => settleDatasetReplace(false)}
        />
      )}
      {outputSource && (
        <OutputDialog
          zpl={currentZpl}
          source={outputSource}
          facts={menuFlags}
          onClose={closeOutput}
          onPrintImage={handlePrint}
          onPrintTspl={handlePrintTspl}
          onPrintChannel={handlePrintChannel}
          capturePreview={capturePreview}
          onExportPdf={(scope, imposition) => (scope === "batch" ? exportBatchPdf(imposition) : exportPdf(imposition))}
          onExportPng={handleExportPng}
        />
      )}
      <PrintStationModal
        zpl={currentZpl}
        facts={menuFlags}
        onPrintImage={handlePrint}
        onPrintTspl={handlePrintTspl}
        onPrintChannel={handlePrintChannel}
        capturePreview={capturePreview}
      />
      <FirstArticleDialog />
      {pdfProgress && <PdfExportDialog progress={pdfProgress} onCancel={cancelPdfExport} />}
      <PrinterSettingsModal />
      {printerSetupOpen && <PrinterSetupWizard />}
      <TemplateLibraryModal />
      <StarterLibraryModal />
      {industryCodesOpen && <IndustryCodesModal onClose={() => setIndustryCodesOpen(false)} />}
        {workbenchOpen && <WorkbenchModal onClose={() => setWorkbenchOpen(false)} />}
      <PrintJobsPanel />
      <Gs1ContentModal />
      <ContentBuilderModal />
      <VariableBuilderModal />
      {aiOpen && <AiAssistantModal onClose={() => setAiOpen(false)} />}
      {legacyRestoreOpen && <LegacyRestoreModal onClose={() => setLegacyRestoreOpen(false)} />}
      {newLabelWizardOpen && (
        <NewLabelWizard
          onClose={() => setNewLabelWizardOpen(false)}
          onOpenTemplates={() => {
            setNewLabelWizardOpen(false);
            setStarterLibraryOpen(true);
          }}
          onAi={() => {
            setNewLabelWizardOpen(false);
            setAiOpen(true);
          }}
          onCreate={(labelConfig, name) => {
            newDocument(labelConfig, name);
            setNewLabelWizardOpen(false);
          }}
        />
      )}
    </>
  );

  // 手机端：同一份画布与两个面板，换成「画布 + 底部三键 + 底部浮层」。
  // 桌面渲染路径完全不经过这里，宽屏上仍是原来的三栏。
  if (isMobile) {
    return (
      <>
        <SourceShadowSync />
        <DndContext sensors={sensors} collisionDetection={collisionDetection}>
          <MobileLayout
          title="LWLabel"
          subtitle={`${mmToUnit(label.widthMm, unit)} × ${mmToUnit(label.heightMm, unit)} ${unit} · ${label.dpmm} dpmm`}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={() => undo()}
          onRedo={() => redo()}
          menuSections={mobileMenuSections}
          selectedCount={selectedCount}
          onPrint={openOutput}
          notices={renderNotices()}
          canvas={
            <LabelCanvas
              ref={canvasRef}
              mobile
              unit={unit}
              showGrid={showGrid}
              onGridToggle={() => setCanvasSettings({ showGrid: !showGrid })}
              snapEnabled={snapEnabled}
              onSnapToggle={() => setCanvasSettings({ snapEnabled: !snapEnabled })}
              smartSnapEnabled={smartSnapEnabled}
              selectionGuidesEnabled={selectionGuidesEnabled}
              onSelectionGuidesToggle={() => setCanvasSettings({ selectionGuidesEnabled: !selectionGuidesEnabled })}
              snapSizeMm={snapSizeMm}
              onSnapSizeChange={(v) => setCanvasSettings({ snapSizeMm: v })}
              zoom={canvasSettings.zoom}
              onZoomChange={(v) => setCanvasSettings({ zoom: v })}
              viewRotation={canvasSettings.viewRotation}
              onViewRotationChange={(v) => setCanvasSettings({ viewRotation: v })}
              onOpenProperties={rightPanel.expand}
            />
          }
          palette={<MobileObjectPalette />}
          inspector={<RightSidebar canvasRef={canvasRef} mobile />}
          />
        </DndContext>
        {overlays}
      </>
    );
  }
  return (

    <div className="flex flex-col h-screen overflow-hidden bg-bg text-text font-sans">
      <SourceShadowSync />
      {/* Desktop: the menu model renders as the native OS menu; undo/redo and
          the history timeline ride its Edit menu plus the keyboard shortcuts,
          and theme/language live in the settings. */}
      {/* 二次开发：Windows 上改为窗口内的自绘菜单栏（MenuBar），不再挂系统原生菜单，
          否则标题栏下会多出一条"文件/编辑/帮助"，与自绘栏重复。macOS 仍保留系统菜单（平台惯例）。 */}
      {isDesktopShell && isMacDesktop && (
        <NativeMenuBridge
          model={menuModel}
          submenuLabels={{ file: t.app.file, edit: t.app.editMenu, help: t.app.helpMenu, quit: t.app.quitMenu }}
          handlers={menuHandlers}
          icons={MENU_ICONS}
        />
      )}
      {/* Header: web only; the desktop build has no header row. */}
      {!isDesktopShell && (
        <header className="h-11 shrink-0 flex items-center justify-between px-4 border-b border-border bg-surface-2">
          <div className="flex items-center gap-3">
            <button
              onClick={() => selectObject(null)}
              className="text-accent font-semibold tracking-tight text-sm hover:opacity-75 transition-opacity"
            >
              LWLabel
            </button>
            <span className="text-border-2 select-none">·</span>
            <span className="font-mono text-xs text-muted">
              {mmToUnit(label.widthMm, unit)} × {mmToUnit(label.heightMm, unit)} {unit} · {label.dpmm} dpmm
            </span>
          </div>

          <div className="flex items-center gap-1">
            <div className="w-px h-4 bg-border mx-1" />

            <Tooltip content={`${t.app.undo} (${kbd('Z')})`}>
              <button
                onClick={() => undo()}
                disabled={!canUndo}
                aria-label={t.app.undo}
                className="p-1.5 rounded text-muted hover:text-text hover:bg-border disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowUturnLeftIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content={`${t.app.redo} (${kbd('Z', { shift: true })})`}>
              <button
                onClick={() => redo()}
                disabled={!canRedo}
                aria-label={t.app.redo}
                className="p-1.5 rounded text-muted hover:text-text hover:bg-border disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowUturnRightIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <HistoryDropdown />

            <div className="w-px h-4 bg-border mx-1" />

            {/* Theme, language, GitHub: web-header power gestures, unchanged
                from the pre-native-menu layout. Desktop has no header. */}
            <Tooltip content={darkTheme ? t.app.themeLight : t.app.themeDark}>
              <button
                onClick={() => setTheme(darkTheme ? "light" : "dark")}
                aria-label={t.app.themeToggle}
                className="p-1.5 rounded text-muted hover:text-text hover:bg-border transition-colors"
              >
                {darkTheme ? (
                  <SunIcon className="w-3.5 h-3.5" />
                ) : (
                  <MoonIcon className="w-3.5 h-3.5" />
                )}
              </button>
            </Tooltip>

            <DropdownMenu
              label={<GlobeAltIcon className="w-3.5 h-3.5" />}
              ariaLabel={t.printerSettings.app.language}
              maxHeight="260px"
            >
              {localeOptions().map(({ value, label }) => (
                <DropdownItem
                  key={value}
                  onClick={() => setLocale(value)}
                  shortcut={value === locale ? "✓" : undefined}
                >
                  {label}
                </DropdownItem>
              ))}
            </DropdownMenu>

            <Tooltip content="GitHub">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="p-1.5 rounded text-muted hover:text-text hover:bg-border transition-colors"
              >
                <GitHubIcon className="w-3.5 h-3.5" />
              </a>
            </Tooltip>

            <div className="w-px h-4 bg-border mx-1" />

            <DropdownMenu label={t.app.file}>
              {menuModel.file.map((section, i) => (
                <div key={i} className="contents">
                  {i > 0 && <DropdownSeparator />}
                  {section.map((item) => (
                    <DropdownItem
                      key={item.id}
                      icon={MENU_ICONS[item.id]}
                      onClick={menuHandlers[item.id]}
                      disabled={!item.enabled}
                    >
                      {item.label}
                    </DropdownItem>
                  ))}
                </div>
              ))}
            </DropdownMenu>
          </div>
        </header>
      )}

      {/* Web only: desktop routes open/import through native dialogs
          (lib/fileDialogs), so these inputs never fire there. */}
      {!isDesktopShell && (
        <>
          <input
            ref={loadInputRef}
            type="file"
            multiple
            accept={acceptAttr(DESIGN_OPEN_FILTER)}
            className="hidden"
            onChange={handleLoad}
          />
          <input
            ref={csvInputRef}
            type="file"
            multiple
            accept={acceptAttr(CSV_FILTER)}
            className="hidden"
            onChange={handleCsvImport}
          />
        </>
      )}

      {/* Notices */}
      {renderNotices()}
      {/* 桌面版：自绘标题栏（图标 + 名称 + 文档标签 + 窗口按钮），标签不再单独占一行。
          Web 版没有窗口，仍用原来独立的标签条。 */}
      {isDesktopShell && <TitleBar />}
      {isDesktopShell && <WindowResizeHandles />}

      {/* 功能区：仿 Office 的分组工具条，桌面版也有（原桌面版无顶部栏）。
          原来的横排菜单收进最左侧的「菜单」下拉，紧挨在新建之前。 */}
      <Ribbon
        menu={
          <MenuBar
            onNew={handleNew}
            onOpen={handleOpen}
            onSave={handleSave}
            onSaveAs={handleSaveAs}
            onTemplateLibrary={() => setTemplateLibraryOpen(true)}
            onStarterLibrary={() => setStarterLibraryOpen(true)}
            starterLibraryLabel={t.app.starterLibrary}
            onIndustryCodes={() => setIndustryCodesOpen(true)}
            onOpenWorkbench={() => setWorkbenchOpen(true)}
            industryCodesLabel={industryCodesLabel}
            onPrintJobs={() => setPrintJobsOpen(true)}
            templateLibraryLabel={t.app.templateLibrary}
            printJobsLabel={t.app.printJobs}
            onImportZpl={openZplImport}
            onExportZpl={handleDownload}
            onImportCsv={openCsvPicker}
            onConnectData={openConnectWizard}
            onOutput={openOutput}
            onPrintStation={() => setPrintStationOpen(true)}
            printStationLabel={printStationLabel}
            onFirstArticle={() => setFirstArticleOpen(true)}
            firstArticleLabel={firstArticleLabel}
            onPrinterSettings={() => setPrinterSettingsTab("appSettings")}
            onOutputSettings={() => setPrinterSettingsTab("output")}
            onAddPage={addPage}
            onLabelSettings={() => {
              rightPanel.expand();
              setSidebarTab("properties");
            }}
            showGrid={showGrid}
            onToggleGrid={() => setCanvasSettings({ showGrid: !showGrid })}
            snapEnabled={snapEnabled}
            onToggleSnap={() => setCanvasSettings({ snapEnabled: !snapEnabled })}
            onToggleLeft={leftPanel.collapsed ? leftPanel.expand : leftPanel.collapse}
            onToggleRight={rightPanel.collapsed ? rightPanel.expand : rightPanel.collapse}
            onToggleTheme={() => setTheme(darkTheme ? "light" : "dark")}
            onGithub={() => void openExternal(REPO_URL)}
          />
        }
        onNew={handleNew}
        onOpen={handleOpen}
        onSave={handleSave}
        onImport={openZplImport}
        onExport={handleDownload}
        onPrint={openOutput}
        onAi={() => setAiOpen(true)}
        onRestoreLegacy={() => setLegacyRestoreOpen(true)}
        onUndo={() => undo()}
        onRedo={() => redo()}
        canUndo={canUndo}
        canRedo={canRedo}
        documentMeta={`${mmToUnit(label.widthMm, unit)} × ${mmToUnit(label.heightMm, unit)} ${unit} · ${label.dpmm} dpmm`}
      />

      {/* 文字格式条：仿专业标签软件，紧贴主工具条下面一行，只作用于选中的文字对象。 */}
      <TextToolbar />

      {/* 文档标签栏：Web 版在此；桌面版已并进上面的自绘标题栏。 */}
      {!isDesktopShell && <DocumentTabs />}

      {/* Main area: 3 columns */}
      <DndContext sensors={sensors} collisionDetection={collisionDetection}>
      <div ref={mainRowRef} className="flex flex-1 min-h-0 overflow-hidden gap-2 px-2 pb-2">
        {leftPanel.collapsed ? (
          <PaneToggle side="left" open={false} title={t.app.expand} onToggle={leftPanel.expand} />
        ) : libraryOpen ? (
          <aside className="ui-panel w-[228px] shrink-0 flex flex-col min-h-0">
            <div className="shrink-0 flex items-center justify-between border-b border-border bg-surface pl-2 pr-1 py-1">
              <span className="text-[11px] font-medium text-text">{c.paletteTitle}</span>
              <div className="flex items-center">
                <PaletteEditToggle />
                <PaletteViewToggle />
                <PaneToggle side="left" open title={c.paletteCollapse} onToggle={() => setLibraryOpen(false)} />
              </div>
            </div>
            <ObjectPalette />
          </aside>
        ) : (
          <PaneToggle side="left" open={false} title={c.paletteExpand} onToggle={() => setLibraryOpen(true)} />
        )}

        <main
          className="ui-panel relative flex-1 min-h-0 overflow-hidden"
          // The welcome card lets the pointer through, so a first press reaches
          // the canvas; the same press retires the card on the way down.
          onPointerDownCapture={(e) => {
            // A press on the card's own buttons must not retire the card before
            // the click lands, or the button unmounts and the click is lost.
            if ((e.target as HTMLElement).closest("[data-welcome-card]")) return;
            if (!hasObjects && !welcomeDismissed) dismissWelcome();
          }}
        >
          {showCanvas ? (
            <LabelCanvas
              ref={canvasRef}
              unit={unit}
              showGrid={showGrid}
              onGridToggle={() => setCanvasSettings({ showGrid: !showGrid })}
              snapEnabled={snapEnabled}
              onSnapToggle={() => setCanvasSettings({ snapEnabled: !snapEnabled })}
              smartSnapEnabled={smartSnapEnabled}
              selectionGuidesEnabled={selectionGuidesEnabled}
              onSelectionGuidesToggle={() => setCanvasSettings({ selectionGuidesEnabled: !selectionGuidesEnabled })}
              snapSizeMm={snapSizeMm}
              onSnapSizeChange={(v) => setCanvasSettings({ snapSizeMm: v })}
              zoom={canvasSettings.zoom}
              onZoomChange={(v) => setCanvasSettings({ zoom: v })}
              viewRotation={canvasSettings.viewRotation}
              onViewRotationChange={(v) => setCanvasSettings({ viewRotation: v })}
              onOpenProperties={rightPanel.expand}
            />
          ) : (
            <EmptyWorkspace
              onNew={() => setNewLabelWizardOpen(true)}
              onOpenFile={handleOpen}
              onOpenTemplates={() => setStarterLibraryOpen(true)}
              onAi={() => setAiOpen(true)}
            />
          )}
          {/* First-run card: only over a genuinely empty, editable canvas, so
              it never covers a loaded design or a frozen preview snapshot. */}
          {showCanvas && !hasObjects && !welcomeDismissed && !editorFrozen && (
            <WelcomeCard
              onAi={() => setAiOpen(true)}
              onOpenTemplates={() => setStarterLibraryOpen(true)}
              onOpenFile={handleOpen}
              onImportZpl={openZplImport}
              onOpenPrintTarget={() => setPrinterSettingsTab("printTarget")}
              onOpenPrinterSetup={openPrinterSetup}
              onOpenShortcuts={() => setPrinterSettingsTab("appSettings")}
            />
          )}
        </main>

        {rightPanel.collapsed ? (
          <PaneToggle side="right" open={false} title={t.app.expand} onToggle={rightPanel.expand} />
        ) : (
          <RightSidebar canvasRef={canvasRef} onCollapse={rightPanel.collapse} />
        )}
      </div>
      </DndContext>

      {/* Output panel: shrinkable, unlike the header and the notices, so a tall panel claims the main row's space first. */}
      <div
        className="ui-panel mx-2 mb-2 min-h-0 flex flex-col"
        style={{ height: outputPanel.collapsed ? "auto" : outputPanel.height }}
      >
        <div className="flex-1 overflow-hidden">
          <ZPLOutput
            collapsed={outputPanel.collapsed}
            onCollapse={outputPanel.collapse}
            onExpand={outputPanel.expand}
            onResizeMouseDown={outputPanel.onMouseDown}
          />
        </div>
      </div>

      <StatusBar />

      {overlays}
    </div>
  );
}

