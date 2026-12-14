import { XMarkIcon } from "@heroicons/react/16/solid";
import { useCallback, useEffect, useState } from "react";
import { useT } from "../../hooks/useT";
import { DialogShell } from "../ui/DialogShell";
import { RadioOption } from "../ui/RadioOption";
import { SegmentedStrip, type Segment } from "../ui/SegmentedStrip";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";
import { useLabelStore, selectPrinterReading, selectEffectivePreviewProvider } from "../../store/labelStore";
import { formatTemplate } from "../../lib/formatTemplate";
import { isDesktopShell } from "../../lib/platform";
import { needsRawChannel, type PrintWay } from "../../lib/printTarget";
import { designQuantitySteersSend } from "../../lib/sendZpl";
import { printerCommandSet } from "../../lib/tspl";
import { wayHint, wayLabel } from "../../lib/printWayText";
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
import { useLabelaryConsent } from "../../hooks/useLabelaryConsent";
import { useDocumentQuery } from "../../hooks/useDocumentQuery";
import { usePrintWays } from "../../hooks/usePrintWays";
import { useSendNotices } from "../../hooks/useSendNotices";
import { ActiveRowNotice, DatasetNotice } from "./DatasetNotice";
import { SystemPrintBody } from "./SystemPrintBody";
import { RendererSelect } from "./RendererSelect";
import { ZebraWayPanel } from "./ZebraWayPanel";
import { PrintForm } from "./PrintForm";
import { focusPrintForm, submitsPrintForm } from "./printFormSubmit";
import { PrintQuantityInput } from "../PrinterSettings/PrintQuantityInput";
import { LabelPreview } from "./LabelPreview";
import { PreflightDialog } from "../Preflight/PreflightDialog";
import { usePreflightGate } from "../../hooks/usePreflightGate";
import type { PreflightReport } from "../../lib/preflightApi";
import { applyAutoFixes, autoFixableIssues } from "../../lib/preflightFix";
import type { LocalChannel } from "../../lib/printChannel";
import { PrintFormRuntimeStep } from "./PrintFormRuntimeStep";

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
  onExportPdf: (scope: PdfScope) => void;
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
  const choice = useLabelStore((s) => s.outputChoice);
  const setOutputChoice = useLabelStore((s) => s.setOutputChoice);
  const printForm = useLabelStore((s) => s.printForm);
  const variables = useLabelStore((s) => s.variables);
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  // A print form is a label-document feature; setup scripts skip the step.
  const needsFormStep = source === "label" && !!printForm && printForm.fields.length > 0;
  const [formConfirmed, setFormConfirmed] = useState(!needsFormStep);
  const close = () => {
    setRuntimeAnswers(null);
    onClose();
  };

  const kinds = offeredKinds(source, facts);
  const kind = effectiveKind(choice.kind, kinds);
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
  // 打印取值表单看的是这条路由：Zebra 通道按整份文档取，系统打印/PNG/批量只取当前页。
  const route: OutputRoute = kind === "print" ? { kind, way: ways.way } : { kind, format: choice.fileFormat, scope };
  // 焦点陷阱先抓关闭按钮，所以取值表单的聚焦排在它后面。
  useEffect(focusPrintForm, []);
  // 打印份数：Zebra 通道写进 ^PQ，一份 = 一张标签；系统打印交给操作系统的份数设置。
  // 召回格式和带 overlay 的页面按打印机里的字节打印，改 ^PQ 不会生效，这时不显示该字段。
  // TSPL 队列例外：它不发送 ZPL，而是把整页画成位图后用 PRINT n,1 控制份数，所以照样可调。
  const quantitySteersDesign = useLabelStore(designQuantitySteersSend);
  const localDevice = ways.devices.local.devices.find((d) => d.system_name === ways.devices.local.selectedId);
  const tsplLocal = ways.way === "local" && localDevice !== undefined && printerCommandSet(localDevice) === "tspl";
  const quantityApplies = ways.way !== "system" && (quantitySteersDesign || tsplLocal);
  const { sample, query } = useDocumentQuery(source, zpl);
  const waySegments: Segment<PrintWay>[] = ways.offered.map((key) => ({
    key,
    label: wayLabel(loc, key),
    hint: wayHint(loc, key, isDesktopShell),
  }));

  // The render takes seconds over the network, and the dialog stays to show that it is working.
  const [rendering, setRendering] = useState(false);
  const checking = useLabelStore(selectPrinterReading);
  const renderer = useLabelStore(selectEffectivePreviewProvider);
  const { gate, notice } = useLabelaryConsent();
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
    gate(() => {
      setRendering(true);
      void onPrintImage().then(close, close);
    });
  };

  /** The system dialog's press: preflight first, then the existing consent
   *  gate and render path. Warnings show and let the operator continue. */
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
  // The PDF progress dialog takes over from here, and this modal would sit over it.
  const exportPdf = () =>
    gate(() => {
      close();
      onExportPdf(scope);
    });
  // The save dialog takes over, and the canvas draws the PNG without asking a renderer.
  const exportPng = () => {
    close();
    onExportPng();
  };

  return (
    <>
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
        boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[1000px] max-w-[96vw] min-h-[30rem] max-h-[88vh] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
          <span id="output-title" className="text-[15px] font-semibold text-text">
            {source === "setupScript" ? loc.heading : loc.outputHeading}
          </span>
          <button
            onClick={onClose}
            aria-label={t.app.close}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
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

        {printForm && !formConfirmed ? (
          <PrintFormRuntimeStep
            printForm={printForm}
            variables={variables}
            onConfirmed={() => setFormConfirmed(true)}
          />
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
                  {/* The first row's bytes carry every command a send carries, which the dialog may never have shown. */}
                  {ways.way !== "system" && <ImpactNotices zpl={sample} />}
                </>
              )}
              <div className="flex flex-col gap-1.5 px-5 py-3 border-b border-border">
                <span className={sectionHeadingCls}>{loc.wayHeading}</span>
                <div>
                  <SegmentedStrip label={loc.wayHeading} segments={waySegments} current={ways.way} onPick={ways.choose} />
                </div>
              </div>
              {/* ZPL 通道把份数写成 ^PQ；TSPL 队列画位图后写 PRINT n,1；系统打印由操作系统的对话框问份数。 */}
              {source === "label" && quantityApplies && query.labels > 0 && (
                <div className="px-3 py-2.5 border-b border-border">
                  <PrintQuantityInput command={tsplLocal ? "PRINT" : "^PQ"} />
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

      {notice}
    </>
  );
}

