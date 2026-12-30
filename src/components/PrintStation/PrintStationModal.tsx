import { XMarkIcon } from "@heroicons/react/16/solid";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  initialFormAnswers,
  validateFormAnswers,
  type FormAnswers,
} from "@lwlabel/core/lib/printForm";
import { useT } from "../../hooks/useT";
import { useDocumentQuery } from "../../hooks/useDocumentQuery";
import { usePreflightGate } from "../../hooks/usePreflightGate";
import { usePrintWays } from "../../hooks/usePrintWays";
import { applyAutoFixes, autoFixableIssues } from "../../lib/preflightFix";
import type { PreflightReport } from "../../lib/preflightApi";
import { printerKind } from "../../lib/localPrint";
import { isDesktopShell } from "../../lib/platform";
import { printerCommandSet } from "../../lib/tspl";
import { needsRawChannel, type PrintWay } from "../../lib/printTarget";
import type { OutputFacts } from "../../lib/outputChoice";
import type { LocalChannel } from "../../lib/printChannel";
import { wayHint, wayLabel } from "../../lib/printWayText";
import { PrintWayIcon } from "../Output/PrintWayIcon";
import { useLabelStore, selectEffectivePreviewProvider, selectPrinterReading, selectBatchInputs } from "../../store/labelStore";
import { printFormStrings } from "../../locales/printFormStrings";
import { printStationStrings } from "../../locales/printStationStrings";
import { DialogShell } from "../ui/DialogShell";
import { SegmentedStrip, type Segment } from "../ui/SegmentedStrip";
import { sectionHeadingCls } from "../ui/formStyles";
import { PreflightDialog } from "../Preflight/PreflightDialog";
import { PrintQuantityInput } from "../PrinterSettings/PrintQuantityInput";
import { SerialPrintControls } from "../Output/SerialPrintControls";
import { LabelPreview } from "../Output/LabelPreview";
import { SystemPrintBody } from "../Output/SystemPrintBody";
import { ZebraWayPanel } from "../Output/ZebraWayPanel";
import { RuntimeField } from "../Output/PrintFormRuntimeStep";
import { PRINT_FORM_ID } from "../Output/printFormSubmit";
import { isBuiltinFormFieldType, type PrintFormField } from "@lwlabel/core/types/PrintForm";
import {
  applyFormBuiltins,
  buildPrinterChoices,
  initialBuiltinFormAnswers,
} from "../../lib/printFormBuiltins";

interface Props {
  zpl: () => string;
  facts: OutputFacts;
  onPrintImage: () => Promise<void>;
  onPrintTspl?: (printer: string) => Promise<void>;
  onPrintChannel?: (printer: string, channel: LocalChannel, profileId: string) => Promise<"queued" | "sent">;
  capturePreview?: () => Promise<Blob | null>;
}

/** Operator-facing print station. Unlike the output dialog it has no file
 *  export or destination tabs: it shows the design's print form, the chosen
 *  printer way, a live preview and one send action. */
export function PrintStationModal(props: Props) {
  const open = useLabelStore((s) => s.printStationOpen);
  if (!open) return null;
  return <Station {...props} />;
}

function Station({ zpl, facts, onPrintImage, onPrintTspl, onPrintChannel, capturePreview }: Props) {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const ps = printStationStrings(locale);
  const setPrintStationOpen = useLabelStore((s) => s.setPrintStationOpen);
  const printForm = useLabelStore((s) => s.printForm);
  const variables = useLabelStore((s) => s.variables);
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  const setRuntimeRowAnswers = useLabelStore((s) => s.setRuntimeRowAnswers);
  const setRuntimeStartSerial = useLabelStore((s) => s.setRuntimeStartSerial);
  const effectiveForm = printForm && printForm.fields.length > 0 ? printForm : null;
  const perRecord = effectiveForm?.trigger === 'perRecord';
  const recordTotal = perRecord
    ? Math.max(1, selectBatchInputs(useLabelStore.getState())?.dataset.rows.length ?? 0)
    : 1;
  const [recordIndex, setRecordIndex] = useState(0);
  const collectedRef = useRef<FormAnswers[]>([]);
  const pf = printFormStrings(locale);

  const [answers, setAnswers] = useState<FormAnswers>(() =>
    effectiveForm
      ? initialFormAnswers(effectiveForm, variables, initialBuiltinFormAnswers(useLabelStore.getState().label))
      : {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formMessage, setFormMessage] = useState("");

  const nameById = new Map(variables.map((v) => [v.id, v.name]));
  const fieldLabel = (field: PrintFormField): string =>
    isBuiltinFormFieldType(field.type)
      ? field.type === 'quantity'
        ? pf.typeQuantity
        : field.type === 'startSerial'
          ? pf.typeStartSerial
          : pf.typePrinter
      : (nameById.get(field.variableId) ?? '?');

  // Live preview: typing a field updates the same runtime answers the print
  // engine reads, and closing clears them so defaults return.
  useEffect(() => {
    if (effectiveForm) setRuntimeAnswers(answers);
  }, [answers, effectiveForm, setRuntimeAnswers]);
  useEffect(() => {
    return () => {
      useLabelStore.getState().setRuntimeAnswers(null);
      useLabelStore.getState().setRuntimeRowAnswers(null);
      useLabelStore.getState().setRuntimeStartSerial(null);
    };
  }, []);

  const setAnswer = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      if (!(fieldId in prev)) return prev;
      const { [fieldId]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
  };

  const validateAndApply = useCallback((): boolean => {
    if (!effectiveForm) {
      setRuntimeAnswers(null);
      return true;
    }
    const nextErrors = validateFormAnswers(effectiveForm, answers);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormMessage(ps.fillRequired);
      return false;
    }
    setErrors({});
    if (perRecord && recordIndex < recordTotal - 1) {
      collectedRef.current = [...collectedRef.current, answers];
      setAnswers(initialFormAnswers(effectiveForm, variables, initialBuiltinFormAnswers(useLabelStore.getState().label)));
      setRecordIndex(recordIndex + 1);
      setFormMessage(pf.recordProgress.replace('{current}', String(recordIndex + 2)).replace('{total}', String(recordTotal)));
      return false;
    }
    setFormMessage("");
    if (perRecord && recordTotal > 1) {
      setRuntimeRowAnswers([...collectedRef.current, answers]);
    } else {
      setRuntimeRowAnswers(null);
    }
    applyFormBuiltins(effectiveForm, answers);
    setRuntimeAnswers(answers);
    return true;
  }, [answers, effectiveForm, perRecord, pf.recordProgress, recordIndex, recordTotal, ps.fillRequired, setRuntimeAnswers, setRuntimeRowAnswers, variables]);

  const close = () => {
    setRuntimeAnswers(null);
    setRuntimeRowAnswers(null);
    setRuntimeStartSerial(null);
    setPrintStationOpen(false);
  };

  const ways = usePrintWays("label", facts);
  const printerOptions = buildPrinterChoices(ways.devices, {
    local: pf.printerLocal,
    usb: pf.printerUsb,
    server: pf.printerServer,
  });
  const { query } = useDocumentQuery("label", zpl);
  const renderer = useLabelStore(selectEffectivePreviewProvider);
  const checking = useLabelStore(selectPrinterReading);
  const localDevice = ways.devices.local.devices.find((d) => d.system_name === ways.devices.local.selectedId);
  const tsplLocal = ways.way === "local" && localDevice !== undefined && printerCommandSet(localDevice) === "tspl";
  const imageLocal = ways.way === "local" && localDevice !== undefined && printerKind(localDevice) === "other";
  const localChannel = useLabelStore((s) => s.printTarget.localChannel);
  const quantityCommand = tsplLocal ? "PRINT" : ways.way === "system" || imageLocal || localChannel === "gdi" ? null : "^PQ";
  const waySegments: Segment<PrintWay>[] = ways.offered.map((key) => ({
    key,
    label: wayLabel(t.zebraPrint, key),
    hint: wayHint(t.zebraPrint, key, isDesktopShell),
    icon: <PrintWayIcon way={key} />,
  }));

  const [rendering, setRendering] = useState(false);
  const checkDesign = usePreflightGate();
  const [preflightGate, setPreflightGate] = useState<{
    report: PreflightReport;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const [fixing, setFixing] = useState(false);
  const [fixedCount, setFixedCount] = useState(0);

  /** Validate the form first, then run the same pre-press gate as the output dialog. */
  const askPreflight = useCallback(async (): Promise<boolean> => {
    if (!validateAndApply()) return false;
    const outcome = await checkDesign();
    if (outcome.status === "ok" || outcome.status === "skipped" || outcome.status === "failed") return true;
    return new Promise<boolean>((resolve) => {
      setFixedCount(0);
      setPreflightGate({ report: outcome.report, resolve });
    });
  }, [checkDesign, validateAndApply]);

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

  const runSystemPrint = useCallback(async (): Promise<void> => {
    setRendering(true);
    try {
      await onPrintImage();
    } finally {
      setRendering(false);
    }
  }, [onPrintImage]);

  const requestSystemPrint = useCallback(() => {
    void askPreflight().then((ok) => {
      if (!ok) return;
      return runSystemPrint();
    });
  }, [askPreflight, runSystemPrint]);

  const jumpToIssue = (objectId: string, pageIndex?: number) => {
    preflightGate?.resolve(false);
    setPreflightGate(null);
    const store = useLabelStore.getState();
    if (pageIndex !== undefined) store.setCurrentPage(pageIndex);
    store.selectObject(objectId);
    close();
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
        labelledBy="print-station-title"
        boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[1180px] max-w-[96vw] min-h-[32rem] max-h-[90vh] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
          <div className="min-w-0">
            <span id="print-station-title" className="text-[15px] font-semibold text-text">{ps.title}</span>
            <p className="mt-0.5 truncate text-[11px] text-muted">{ps.subtitle}</p>
          </div>
          <button
            onClick={close}
            aria-label={t.app.close}
            data-testid="print-station-close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="flex w-[360px] shrink-0 flex-col border-r border-border">
            <div className="shrink-0 border-b border-border px-5 py-3">
              <h3 className="text-sm font-semibold text-text">{ps.formHeading}</h3>
              {perRecord && recordTotal > 1 && (
                <p className="mt-1 text-[11px] font-medium text-accent" data-testid="print-station-record-progress">
                  {pf.recordProgress.replace('{current}', String(recordIndex + 1)).replace('{total}', String(recordTotal))}
                </p>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              {effectiveForm ? (
                <form
                  id={PRINT_FORM_ID}
                  onSubmit={(e) => e.preventDefault()}
                  className="flex flex-col gap-3.5"
                >
                  {effectiveForm.fields.map((field) => (
                    <RuntimeField
                      key={field.id}
                      field={field}
                      label={fieldLabel(field)}
                      value={answers[field.id] ?? ""}
                      error={
                        errors[field.id]
                          ? errors[field.id] === "invalidNumber"
                            ? pf.invalidNumberError
                            : pf.requiredError
                          : undefined
                      }
                      printerOptions={printerOptions}
                      t={pf}
                      onChange={(value) => setAnswer(field.id, value)}
                    />
                  ))}
                </form>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="rounded-lg border border-border bg-surface-2/60 px-4 py-3">
                    <p className="text-sm font-medium text-text">{ps.noFormTitle}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">{ps.noFormHint}</p>
                  </div>
                  {variables.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[11px] font-medium text-muted">{ps.defaultsHeading}</p>
                      {variables.map((v) => (
                        <div key={v.id} className="flex items-baseline justify-between gap-3 rounded-md border border-border px-3 py-1.5">
                          <span className="truncate font-mono text-[11px] text-muted">{v.prompt || v.name}</span>
                          <span className="truncate text-xs text-text">{v.defaultValue || ps.emptyValue}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {formMessage && (
                <p role="alert" className="mt-3 font-mono text-[11px] text-amber-500">{formMessage}</p>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-border px-5 py-3">
              <h3 className="text-sm font-semibold text-text">{ps.outputHeading}</h3>
            </div>
            <div className="flex flex-col flex-1 min-h-0">
              <div className="shrink-0">
                <div className="flex flex-col gap-1.5 px-5 py-3 border-b border-border">
                  <span className={sectionHeadingCls}>{t.zebraPrint.wayHeading}</span>
                  <div>
                    <SegmentedStrip
                      label={t.zebraPrint.wayHeading}
                      segments={waySegments}
                      current={ways.way}
                      onPick={ways.choose}
                      iconOnly
                    />
                  </div>
                </div>
                {/* 标签打印始终显示同一份份数设置，不随打印机/通道/模板变化。 */}
                <div className="px-3 py-2.5 border-b border-border">
                  <PrintQuantityInput command={quantityCommand} />
                  <SerialPrintControls />
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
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
                    onPrintImage={runSystemPrint}
                    onPrintTspl={onPrintTspl}
                    onPrintChannel={onPrintChannel}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="hidden w-[320px] shrink-0 flex-col border-l border-border lg:flex">
            <div className="shrink-0 border-b border-border px-5 py-3">
              <h3 className="text-sm font-semibold text-text">{ps.previewHeading}</h3>
            </div>
            <LabelPreview capturePreview={capturePreview} />
          </div>
        </div>
      </DialogShell>
    </>
  );
}