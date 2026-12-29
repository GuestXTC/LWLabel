import { XMarkIcon } from "@heroicons/react/16/solid";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../hooks/useT";
import { DialogShell } from "../ui/DialogShell";
import { RadioOption } from "../ui/RadioOption";
import { SegmentedStrip, type Segment } from "../ui/SegmentedStrip";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";
import { useLabelStore, selectPrinterReading, selectEffectivePreviewProvider } from "../../store/labelStore";
import { formatTemplate } from "../../lib/formatTemplate";
import { isDesktopShell } from "../../lib/platform";
import { needsRawChannel, type PrintWay } from "../../lib/printTarget";
import { printerKind } from "../../lib/localPrint";
import { printerCommandSet } from "../../lib/tspl";
import { wayHint, wayLabel } from "../../lib/printWayText";
import { PrintWayIcon } from "./PrintWayIcon";
import {
  effectiveKind,
  effectiveScope,
  offeredKinds,
  offeredScopes,
  type FileFormat,
  type OutputFacts,
  type OutputKind,
  type OutputRoute,
  type OutputSource,
  type PdfScope,
} from "../../lib/outputChoice";
import { useDocumentQuery } from "../../hooks/useDocumentQuery";
import { useIsMobile } from "../../hooks/useIsMobile";
import { usePrintWays } from "../../hooks/usePrintWays";
import { useSendNotices } from "../../hooks/useSendNotices";
import { ActiveRowNotice, DatasetNotice, RecordStepControls } from "./DatasetNotice";
import { SystemPrintBody } from "./SystemPrintBody";
import { RendererSelect } from "./RendererSelect";
import { ZebraWayPanel } from "./ZebraWayPanel";
import { PrintForm } from "./PrintForm";
import { focusPrintForm, submitsPrintForm } from "./printFormSubmit";
import { PrintQuantityInput } from "../PrinterSettings/PrintQuantityInput";
import { SerialPrintControls } from "./SerialPrintControls";
import { LabelPreview } from "./LabelPreview";
import { PreflightDialog } from "../Preflight/PreflightDialog";
import { usePreflightGate } from "../../hooks/usePreflightGate";
import type { PreflightReport } from "../../lib/preflightApi";
import { applyAutoFixes, autoFixableIssues } from "../../lib/preflightFix";
import type { LocalChannel } from "../../lib/printChannel";
import { PrintFormRuntimeStep } from "./PrintFormRuntimeStep";
import { printFormStrings } from "../../locales/printFormStrings";
import { buildPrinterChoices } from "../../lib/printFormBuiltins";
import { RuntimeDataFileStep } from "./RuntimeDataFileStep";
import { RuntimeDbQueryStep } from "./RuntimeDbQueryStep";
import { DbRefreshButton } from "./DbRefreshButton";
import { useDbConnectActions } from "../../hooks/useDbConnectActions";
import { extractSqlPlaceholders } from "../../lib/runtimeSql";
import { planImpositionRun, type ImpositionRequest } from "@lwlabel/core/lib/imposition";
import { impositionStrings } from "../../locales/impositionStrings";
import { ReprintDialog } from "./ReprintDialog";

type SheetPreset = "a4p" | "a4l" | "a3p" | "letter" | "custom";
const SHEET_PRESETS: Record<Exclude<SheetPreset, "custom">, { width: number; height: number }> = {
  a4p: { width: 210, height: 297 },
  a4l: { width: 297, height: 210 },
  a3p: { width: 297, height: 420 },
  letter: { width: 216, height: 279 },
};

interface Props {
  /** Read at the click, because a mapped dataset regenerates the code for every data row. */
  zpl: () => string;
  source: OutputSource;
  facts: OutputFacts;
  onClose: () => void;
  onPrintImage: () => Promise<void>;
  /** TSPL 标签机（QR-588/TSC 等）的图像直发：按当前页位图发 SIZE/BITMAP/PRINT。 */
  onPrintTspl?: (printer: string) => Promise<void>;
  /** T4.6 通道分派：按设备能力表或手动覆盖决定 native/raw/gdi。 */
  onPrintChannel?: (printer: string, channel: LocalChannel, profileId: string) => Promise<"queued" | "sent">;
  onExportPdf: (scope: PdfScope, imposition?: ImpositionRequest) => void;
  onExportPng: () => void;
  /** 右栏预览取当前画布图像；缺省时右栏显示占位。 */
  capturePreview?: () => Promise<Blob | null>;
}

function ImpactNotices({ zpl }: { zpl: string }) {
  const notices = useSendNotices(zpl);
  if (notices.length === 0) return null;
  return (
    <div role="status">
      {notices.map((n) => (
        <p key={n} className="px-3 py-1.5 border-b border-border font-mono text-[10px] text-amber-400">
          {n}
        </p>
      ))}
    </div>
  );
}

/** The one place the label leaves the app. The first level is where it goes, the second how, and
 *  the dialog proposes both again next time. */
export function OutputDialog({ zpl, source, facts, onClose, onPrintImage, onPrintTspl, onPrintChannel, onExportPdf, onExportPng, capturePreview }: Props) {
  const t = useT();
  const loc = t.zebraPrint;
  const isMobile = useIsMobile();
  const choice = useLabelStore((s) => s.outputChoice);
  const setOutputChoice = useLabelStore((s) => s.setOutputChoice);
  const printForm = useLabelStore((s) => s.printForm);
  const dataSourceRef = useLabelStore((s) => s.dataSourceRef);
  const variables = useLabelStore((s) => s.variables);
  const locale = useLabelStore((s) => s.locale);
  const labelWidthMm = useLabelStore((s) => s.label.widthMm);
  const labelHeightMm = useLabelStore((s) => s.label.heightMm);
  const pageCount = useLabelStore((s) => s.pages.length);
  const imp = useMemo(() => impositionStrings(locale), [locale]);
  const pf = printFormStrings(locale);
  const [impose, setImpose] = useState(false);
  /** 手机打印三步：0 选打印方式 → 1 预览 → 2 份数与发送。桌面不读这个状态。 */
  const [mobileStep, setMobileStep] = useState<0 | 1 | 2>(0);
  const [reprintOpen, setReprintOpen] = useState(false);
  const zhUi = locale.startsWith("zh");
  const flowText = zhUi
    ? { steps: ["打印方式", "预览", "确认并发送"], back: "上一步", next: "下一步" }
    : { steps: ["Printer", "Preview", "Confirm & print"], back: "Back", next: "Next" };
  const [sheetPreset, setSheetPreset] = useState<SheetPreset>("a4p");
  const [customWidth, setCustomWidth] = useState(210);
  const [customHeight, setCustomHeight] = useState(297);
  const [impMargin, setImpMargin] = useState(2);
  const [impGap, setImpGap] = useState(2);
  const [impColumns, setImpColumns] = useState(0);
  const [impRotate, setImpRotate] = useState(true);
  const [impOptimize, setImpOptimize] = useState(true);
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  const setRuntimeRowAnswers = useLabelStore((s) => s.setRuntimeRowAnswers);
  const setRuntimeStartSerial = useLabelStore((s) => s.setRuntimeStartSerial);
  // A print form is a label-document feature; setup scripts skip the step.
  const needsFormStep = source === "label" && !!printForm && printForm.fields.length > 0;
  const [formConfirmed, setFormConfirmed] = useState(!needsFormStep);
  // #239: a design saved on CSV/Excel asks for the day's file before printing.
  const fileRef = dataSourceRef?.kind === "file" ? dataSourceRef : null;
  const dbRef = dataSourceRef?.kind === "db" ? dataSourceRef : null;
  const needsDbStep =
    source === "label" &&
    !!dbRef?.rawSql &&
    extractSqlPlaceholders(dbRef.rawSql).length > 0;
  const [dbConfirmed, setDbConfirmed] = useState(!needsDbStep);
  const dbProfiles = useLabelStore((s) => s.dbProfiles);
  const { loadFromDb } = useDbConnectActions();
  const autoRefreshWanted = source === "label" && !needsDbStep && dbRef?.refreshBeforePrint === true;
  const [autoRefresh, setAutoRefresh] = useState<"idle" | "busy" | "ok" | "fail">(() =>
    autoRefreshWanted ? "busy" : "idle",
  );
  const autoRefreshStarted = useRef(false);
  const autoRefreshProfile = dbRef ? dbProfiles.find((p) => p.id === dbRef.profileId) : undefined;
  // #242: when "re-query before every print" is enabled on the db link,
  // pull fresh rows as soon as the print dialog opens. Runtime SQL with
  // placeholders refreshes later inside RuntimeDbQueryStep instead.
  useEffect(() => {
    if (autoRefreshStarted.current || !autoRefreshWanted || !dbRef) return;
    autoRefreshStarted.current = true;
    if (!autoRefreshProfile) return;
    void loadFromDb(
      autoRefreshProfile,
      dbRef.table,
      dbRef.rawSql ? { rawSql: dbRef.rawSql } : undefined,
    ).then((ok) => {
      setAutoRefresh(ok ? "ok" : "fail");
    });
    // Only run once on dialog open; a manual refresh afterwards is allowed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const needsFileStep = source === "label" && !!fileRef && isDesktopShell;
  const [fileConfirmed, setFileConfirmed] = useState(!needsFileStep);
  const close = () => {
    setRuntimeAnswers(null);
    setRuntimeRowAnswers(null);
    setRuntimeStartSerial(null);
    onClose();
  };

  const kinds = offeredKinds(source, facts);
  const kind = effectiveKind(choice.kind, kinds);
  const mobilePrint = isMobile && kind === "print";
  // A setup script leaves one kind, and a first level with one entry is no choice to show.
  const choosable = kinds.length > 1;
  const scopes = offeredScopes(facts);
  const scope = effectiveScope(choice.pdfScope, scopes);
  const scopeChoosable = scopes.length > 1;
  const kindText: Record<OutputKind, Segment<OutputKind>> = {
    print: { key: "print", label: loc.kindPrint, hint: loc.kindPrintHint },
    file: { key: "file", label: loc.kindFile, hint: loc.kindFileHint },
  };
  const formatSegments: Segment<FileFormat>[] = [
    { key: "pdf", label: loc.formatPdf, hint: loc.formatPdfHint },
    { key: "png", label: loc.formatPng, hint: loc.formatPngHint },
  ];
  const scopeLabels: Record<PdfScope, string> = {
    design: loc.scopeDesign,
    batch: formatTemplate(loc.scopeCountFmt, { label: loc.scopeBatch, n: String(facts.batchRowCount) }),
  };

  const ways = usePrintWays(source, facts);
  const printerOptions = buildPrinterChoices(ways.devices, {
    local: pf.printerLocal,
    usb: pf.printerUsb,
    server: pf.printerServer,
  });
  // 打印取值表单看的是这条路由：Zebra 通道按整份文档取，系统打印/PNG/批量只取当前页。
  const route: OutputRoute = kind === "print" ? { kind, way: ways.way } : { kind, format: choice.fileFormat, scope };
  // 焦点陷阱先抓关闭按钮，所以取值表单的聚焦排在它后面。
  useEffect(focusPrintForm, []);
  // 打印份数是所有打印机共用的一份设置：输出对话框始终给同一个入口，各发送通道自行落实份数
  // （ZPL 写 ^PQ / 覆盖回放字节、TSPL 写 PRINT 1,n、GDI 位图多页、系统打印按份数重复渲染页面）。
  const localDevice = ways.devices.local.devices.find((d) => d.system_name === ways.devices.local.selectedId);
  const tsplLocal = ways.way === "local" && localDevice !== undefined && printerCommandSet(localDevice) === "tspl";
  const imageLocal = ways.way === "local" && localDevice !== undefined && printerKind(localDevice) === "other";
  const localChannel = useLabelStore((s) => s.printTarget.localChannel);
  const quantityCommand = tsplLocal ? "PRINT" : ways.way === "system" || imageLocal || localChannel === "gdi" ? null : "^PQ";
  const { sample, query } = useDocumentQuery(source, zpl);
  // 标签打印始终显示同一份份数设置；绝不因打印机、通道、模板来源或空内容而隐藏。
  const quantityApplies = source === "label";
  const waySegments: Segment<PrintWay>[] = ways.offered.map((key) => ({
    key,
    label: wayLabel(loc, key),
    hint: wayHint(loc, key, isDesktopShell),
    icon: <PrintWayIcon way={key} />,
  }));

  // The render can take a moment, and the dialog stays to show that it is working.
  const [rendering, setRendering] = useState(false);
  const checking = useLabelStore(selectPrinterReading);
  const renderer = useLabelStore(selectEffectivePreviewProvider);
  // The gate checks the stored design before every send. Desktop runs the
  // same rules locally; a checker fault still lets the press go.
  const checkDesign = usePreflightGate();
  const [preflightGate, setPreflightGate] = useState<{
    report: PreflightReport;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const [fixing, setFixing] = useState(false);
  const [fixedCount, setFixedCount] = useState(0);

  /** Resolve true to let the pending send continue, false to cancel it. */
  const askPreflight = useCallback(async (): Promise<boolean> => {
    const outcome = await checkDesign();
    if (outcome.status === "ok" || outcome.status === "skipped" || outcome.status === "failed") return true;
    return new Promise<boolean>((resolve) => {
      setFixedCount(0);
      setPreflightGate({ report: outcome.report, resolve });
    });
  }, [checkDesign]);

  const continuePrint = () => {
    preflightGate?.resolve(true);
    setPreflightGate(null);
  };
  const cancelPrint = () => {
    preflightGate?.resolve(false);
    setPreflightGate(null);
  };
  const fixAndRetry = async () => {
    if (!preflightGate) return;
    const resolve = preflightGate.resolve;
    setFixing(true);
    const fixed = applyAutoFixes(preflightGate.report);
    setFixedCount(fixed);
    const outcome = await checkDesign();
    setFixing(false);
    if (outcome.status === "ok" || outcome.status === "skipped" || outcome.status === "failed") {
      resolve(true);
      setPreflightGate(null);
      return;
    }
    setPreflightGate({ report: outcome.report, resolve });
  };

  const send = () => {
    setRendering(true);
    void onPrintImage().then(close, close);
  };

  /** The system dialog's press: preflight first, then the render path. Warnings show and let the operator continue. */
  const requestSystemPrint = () => {
    void askPreflight().then((ok) => {
      if (ok) send();
    });
  };

  /** Raw render used by the "other printer" branch inside the Zebra panel;
   *  that panel has already passed through `askPreflight`. */
  const printImage = async () => {
    setRendering(true);
    await onPrintImage();
    close();
  };

  const jumpToIssue = (objectId: string, pageIndex?: number) => {
    preflightGate?.resolve(false);
    setPreflightGate(null);
    const store = useLabelStore.getState();
    if (pageIndex !== undefined) store.setCurrentPage(pageIndex);
    store.selectObject(objectId);
    close();
  };
  // 拼版只是 PDF 文件的排版选项，不影响打印机里的份数或原始 ZPL。
  const sheetSize = sheetPreset === "custom" ? { width: customWidth, height: customHeight } : SHEET_PRESETS[sheetPreset];
  const impositionRequest: ImpositionRequest = {
    sheetWidthMm: sheetSize.width,
    sheetHeightMm: sheetSize.height,
    labelWidthMm,
    labelHeightMm,
    marginMm: Math.max(0, impMargin),
    gapXMm: Math.max(0, impGap),
    gapYMm: Math.max(0, impGap),
    columns: impColumns > 0 ? impColumns : null,
    rows: null,
    allowRotate: impRotate,
    optimizeMargins: impOptimize,
    minMarginMm: 0,
    minGapMm: 0,
  };
  const impositionRun = planImpositionRun(
    impositionRequest,
    scope === "batch" ? facts.batchRowCount : facts.pdfCurrentPageOnly ? 1 : pageCount,
  );
  // The PDF progress dialog takes over from here, and this modal would sit over it.
  const exportPdf = () => {
    close();
    if (impose) onExportPdf(scope, impositionRequest);
    else onExportPdf(scope);
  };
  // The save dialog takes over, and the canvas draws the PNG without asking a renderer.
  const exportPng = () => {
    close();
    onExportPng();
  };

  return (
    <>
      {reprintOpen && <ReprintDialog onClose={() => setReprintOpen(false)} />}
      {preflightGate && (
        <PreflightDialog
          report={preflightGate.report}
          onClose={cancelPrint}
          onJump={jumpToIssue}
          onContinue={continuePrint}
          onFix={() => { void fixAndRetry(); }}
          fixableCount={autoFixableIssues(preflightGate.report).length}
          fixing={fixing}
          fixedCount={fixedCount}
        />
      )}
      <DialogShell
        portal
        onClose={close}
        labelledBy="output-title"
        // A floor on the height keeps the tabs still when a body of another height takes over.
        boxClassName={
          isMobile
            ? "m-output bg-surface flex flex-col overflow-hidden"
            : "bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[1000px] max-w-[96vw] min-h-[30rem] max-h-[88vh] overflow-hidden"
        }
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
          <span id="output-title" className="text-[15px] font-semibold text-text">
            {source === "setupScript" ? loc.heading : loc.outputHeading}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReprintOpen(true)}
              className="rounded-lg border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2"
            >
              {zhUi ? "重印" : "Reprint"}
            </button>
            <button
              onClick={onClose}
              aria-label={t.app.close}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {choosable && (
          <div className="px-5 py-3 border-b border-border shrink-0 bg-surface-2/50">
            <SegmentedStrip
              label={loc.outputHeading}
              segments={kinds.map((key) => kindText[key])}
              current={kind}
              onPick={(next) => setOutputChoice({ kind: next })}
            />
          </div>
        )}

        {mobilePrint && (
          <ol className="m-output-steps" aria-label={flowText.steps.join(" / ")}>
            {flowText.steps.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  data-active={mobileStep === i}
                  data-done={mobileStep > i}
                  disabled={i > mobileStep}
                  aria-current={mobileStep === i ? "step" : undefined}
                  onClick={() => setMobileStep(i as 0 | 1 | 2)}
                >
                  <em>{mobileStep > i ? "✓" : i + 1}</em>
                  <span>{label}</span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {autoRefresh !== "idle" && (
          <div
            role="status"
            className="px-3 py-1.5 border-b border-border font-mono text-[10px] text-muted"
            data-auto-refresh={autoRefresh}
          >
            {autoRefresh === "busy" && autoRefreshProfile
              ? zhUi
                ? "打印前正在重新查询数据库…"
                : "Refreshing database before printing…"
              : autoRefresh === "ok"
                ? zhUi
                  ? "已重新查询数据库，使用最新数据"
                  : "Database refreshed with the latest rows"
                : zhUi
                  ? "打印前数据库刷新失败，请检查连接"
                  : "Database refresh before printing failed — check the connection"}
          </div>
        )}

        {needsDbStep && dbRef && !dbConfirmed ? (
          <RuntimeDbQueryStep sourceRef={dbRef} onConfirmed={() => setDbConfirmed(true)} />
        ) : needsFileStep && fileRef && !fileConfirmed ? (
          <RuntimeDataFileStep sourceRef={fileRef} onConfirmed={() => setFileConfirmed(true)} />
        ) : printForm && !formConfirmed ? (
          <PrintFormRuntimeStep
            printForm={printForm}
            variables={variables}
            printerOptions={printerOptions}
            onConfirmed={() => setFormConfirmed(true)}
          />
        ) : mobilePrint ? (
          <div className="m-output-flow">
            {mobileStep === 0 && (
              <div className="m-output-pane">
                <div className="m-output-scroll">
                  <div className="m-output-heading">{loc.wayHeading}</div>
                  <div className="m-way-list">
                    {waySegments.map((seg) => (
                      <button
                        key={seg.key}
                        type="button"
                        className="m-way-card"
                        data-active={ways.way === seg.key}
                        aria-pressed={ways.way === seg.key}
                        onClick={() => ways.choose(seg.key)}
                      >
                        <span className="m-way-radio" aria-hidden />
                        <span className="m-way-text">
                          <strong>{seg.label}</strong>
                          <span>{seg.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="m-output-footer">
                  <button type="button" className="m-primary-btn" onClick={() => setMobileStep(1)}>
                    {flowText.next}
                  </button>
                </div>
              </div>
            )}

            {mobileStep === 1 && (
              <div className="m-output-pane">
                <div className="m-output-scroll m-output-preview-scroll">
                  {source === "label" && <PrintForm key={JSON.stringify(route)} route={route} />}
                  <RecordStepControls />
                  <div className="m-output-preview-stage">
                    <LabelPreview capturePreview={capturePreview} />
                  </div>
                </div>
                <div className="m-output-footer m-output-footer--split">
                  <button type="button" className="m-secondary-btn" onClick={() => setMobileStep(0)}>
                    {flowText.back}
                  </button>
                  <button type="button" className="m-primary-btn" onClick={() => setMobileStep(2)}>
                    {flowText.next}
                  </button>
                </div>
              </div>
            )}

            {mobileStep === 2 && (
              <div className="m-output-pane">
                <div className="m-output-scroll">
                  {source === "label" && (
                    <>
                      {ways.way === "system" ? <ActiveRowNotice /> : <DatasetNotice />}
                      <DbRefreshButton />
                      {ways.way !== "system" && <ImpactNotices zpl={sample} />}
                    </>
                  )}
                  {quantityApplies && (
                    <div className="m-output-card">
                      <PrintQuantityInput command={quantityCommand} />
                      <SerialPrintControls />
                    </div>
                  )}
                  <div className="m-output-card m-output-send">
                    {ways.way === "system" ? (
                      <SystemPrintBody
                        onPrint={requestSystemPrint}
                        rendering={rendering}
                        locked={checking && needsRawChannel(ways.way, renderer)}
                        query={query}
                      />
                    ) : (
                      <ZebraWayPanel
                        zpl={zpl}
                        way={ways.tab}
                        devices={ways.devices}
                        query={query}
                        onBeforeSend={askPreflight}
                        onPrintImage={printImage}
                        onPrintTspl={onPrintTspl}
                        onPrintChannel={onPrintChannel}
                        onStarted={focusPrintForm}
                      />
                    )}
                  </div>
                </div>
                <div className="m-output-footer">
                  <button type="button" className="m-secondary-btn" onClick={() => setMobileStep(1)}>
                    {flowText.back}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
        <div className="output-body flex flex-1 min-h-0">
          <div className="output-left flex w-[340px] shrink-0 flex-col min-h-0">
        {source === "label" && <PrintForm key={JSON.stringify(route)} route={route} />}
        {kind === "print" && (
          <div className="flex flex-col flex-1 min-h-0">
            {/* The ways strip stays out of the scroll, so only the body of the chosen way moves. */}
            <div className="shrink-0">
              {source === "label" && (
                <>
                  {ways.way === "system" ? <ActiveRowNotice /> : <DatasetNotice />}
                  <RecordStepControls />
                  <DbRefreshButton />
                  {/* The first row's bytes carry every command a send carries, which the dialog may never have shown. */}
                  {ways.way !== "system" && <ImpactNotices zpl={sample} />}
                </>
              )}
              <div className="flex flex-col gap-1.5 px-5 py-3 border-b border-border">
                <span className={sectionHeadingCls}>{loc.wayHeading}</span>
                <div>
                  <SegmentedStrip label={loc.wayHeading} segments={waySegments} current={ways.way} onPick={ways.choose} iconOnly />
                </div>
              </div>
              {/* 所有打印机共用这一个份数入口；不按打印机/通道分开保存。 */}
              {quantityApplies && (
                <div className="px-3 py-2.5 border-b border-border">
                  <PrintQuantityInput command={quantityCommand} />
                  <SerialPrintControls />
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {ways.way === "system" ? (
                <SystemPrintBody onPrint={requestSystemPrint} rendering={rendering} locked={checking && needsRawChannel(ways.way, renderer)} query={query} />
              ) : (
                <ZebraWayPanel zpl={zpl} way={ways.tab} devices={ways.devices} query={query} onBeforeSend={askPreflight} onPrintImage={printImage} onPrintTspl={onPrintTspl} onPrintChannel={onPrintChannel} onStarted={focusPrintForm} />
              )}
            </div>
          </div>
        )}

        {kind === "file" && (
          <div className="flex flex-col gap-3 p-4 flex-1 min-h-0 overflow-y-auto">
            <div className="flex flex-col gap-1">
              <span className={sectionHeadingCls}>{loc.formatHeading}</span>
              <div>
                <SegmentedStrip
                  label={loc.formatHeading}
                  segments={formatSegments}
                  current={choice.fileFormat}
                  onPick={(next) => setOutputChoice({ fileFormat: next })}
                />
              </div>
            </div>

            {choice.fileFormat === "pdf" ? (
              <>
                <RendererSelect />
                {scopeChoosable && (
                  // Flex on an inner box, because a legend inside a flex fieldset lays out per browser.
                  <fieldset className="min-w-0">
                    <legend className={sectionHeadingCls}>{loc.scopeHeading}</legend>
                    <div className="flex flex-col gap-1 pt-1">
                      {scopes.map((value) => (
                        <RadioOption
                          key={value}
                          name="pdf-scope"
                          value={value}
                          current={scope}
                          onSelect={(next) => setOutputChoice({ pdfScope: next })}
                          label={scopeLabels[value]}
                        />
                      ))}
                    </div>
                  </fieldset>
                )}
                <section className="flex flex-col gap-2 rounded border border-border p-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-text">
                    <input
                      type="checkbox"
                      checked={impose}
                      onChange={(e) => setImpose(e.target.checked)}
                      className="h-3.5 w-3.5 accent-accent"
                    />
                    <span className="font-medium">{imp.section}</span>
                    <span className="text-muted">· {imp.enable}</span>
                  </label>
                  {impose && (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-muted">
                        <label className="flex flex-col gap-1">
                          <span>{imp.sheet}</span>
                          <select
                            value={sheetPreset}
                            onChange={(e) => setSheetPreset(e.target.value as SheetPreset)}
                            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                          >
                            <option value="a4p">{imp.a4Portrait}</option>
                            <option value="a4l">{imp.a4Landscape}</option>
                            <option value="a3p">{imp.a3Portrait}</option>
                            <option value="letter">{imp.letter}</option>
                            <option value="custom">{imp.custom}</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span>{imp.columns}</span>
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={impColumns}
                            onChange={(e) => setImpColumns(Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0))))}
                            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                            title={imp.auto}
                          />
                        </label>
                        {sheetPreset === "custom" && (
                          <>
                            <label className="flex flex-col gap-1">
                              <span>{imp.widthMm}</span>
                              <input
                                type="number"
                                min={10}
                                max={1200}
                                value={customWidth}
                                onChange={(e) => setCustomWidth(Number(e.target.value) || 0)}
                                className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span>{imp.heightMm}</span>
                              <input
                                type="number"
                                min={10}
                                max={1200}
                                value={customHeight}
                                onChange={(e) => setCustomHeight(Number(e.target.value) || 0)}
                                className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                              />
                            </label>
                          </>
                        )}
                        <label className="flex flex-col gap-1">
                          <span>{imp.margin}</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step={0.5}
                            value={impMargin}
                            onChange={(e) => setImpMargin(Number(e.target.value) || 0)}
                            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span>{imp.gap}</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step={0.5}
                            value={impGap}
                            onChange={(e) => setImpGap(Number(e.target.value) || 0)}
                            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
                          />
                        </label>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted">
                        <input type="checkbox" checked={impRotate} onChange={(e) => setImpRotate(e.target.checked)} className="h-3.5 w-3.5 accent-accent" />
                        <span>{imp.allowRotate}</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted">
                        <input type="checkbox" checked={impOptimize} onChange={(e) => setImpOptimize(e.target.checked)} className="h-3.5 w-3.5 accent-accent" />
                        <span>{imp.optimize}</span>
                      </label>
                      <p className="text-[11px] text-muted">
                        {impositionRun.feasible
                          ? formatTemplate(imp.summaryFmt, {
                              cols: String(impositionRun.columns),
                              rows: String(impositionRun.rows),
                              per: String(impositionRun.perSheet),
                              sheets: String(impositionRun.sheetsNeeded),
                              saved: String(impositionRun.savedSheets),
                              pct: impositionRun.paperSavePct.toFixed(0),
                            })
                          : imp.summaryEmpty}
                      </p>
                    </>
                  )}
                </section>
                <div className="flex justify-end">
                  <button {...submitsPrintForm} onClick={exportPdf} className={primaryButtonCls}>
                    {scope === "design" && facts.pdfCurrentPageOnly ? t.app.exportPdfCurrentPage : t.app.exportPdf}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <button {...submitsPrintForm} onClick={exportPng} className={primaryButtonCls}>
                  {t.app.exportPng}
                </button>
              </div>
            )}
          </div>
        )}
          </div>
          {kind === "print" && <LabelPreview capturePreview={capturePreview} />}
        </div>
        )}
      </DialogShell>
    </>
  );
}

