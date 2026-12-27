import { useMemo, useState } from "react";
import { printerReadiness } from "@lwlabel/core/lib/hostStatus";
import { useLabelStore } from "../../store/labelStore";
import { buttonCls, disabledCls, inputCls, labelCls, primaryButtonCls } from "../ui/formStyles";
import { fillDoctor, type PrinterDoctorStrings } from "../../locales/printerDoctorStrings";
import { testPagePreviewUrl } from "../../lib/printerTestPage";
import {
  defaultTestSize,
  previewTestPage,
  printTestPage,
  runNativeCalibration,
  type DoctorTarget,
  type DoctorTestSize,
} from "../../lib/printerPrintActions";
import { calibrationScript, allowManualCalibration, buildDiagnosticReport, probeNetworkPrinter, type DiagnosticCheck, type DiagnosticReport } from "../../lib/printerDoctor";
import { probeLocalPrinter, type LocalChannel } from "../../lib/printChannel";
import { clearPrinterOverride, computeCalibrationOffset, emptyOverride, savePrinterOverride, type PrinterOverride } from "../../lib/printerOverrides";
import { readPrinterStatus } from "../../lib/printerStatus";
import { cleanPrinterReply, probeAnswered, probePrinterLanguage, type LanguageProbeResult } from "../../lib/printerLanguage";
import { deviceControlStrings } from "../../locales/deviceControlStrings";

export type DoctorTool = "test" | "calibrate" | "diagnose";

interface ToolBaseProps {
  target: DoctorTarget;
  loc: PrinterDoctorStrings;
  onOpen: (tool: DoctorTool) => void;
}

const NumberField = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: string) => void;
}) => (
  <label className="flex flex-col gap-1">
    <span className={labelCls}>{label}</span>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    />
  </label>
);

export function TestPageTool({ target, loc }: ToolBaseProps) {
  const [size, setSize] = useState<DoctorTestSize>(() => defaultTestSize(target.profile));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const channel = target.kind === "local" ? target.channel : undefined;

  const page = useMemo(() => previewTestPage(target, size, channel), [target, size, channel]);

  const print = async () => {
    setBusy(true);
    setMessage(null);
    setFailed(false);
    const result = await printTestPage(target, size, channel);
    setBusy(false);
    if (result.kind === "sent") {
      setMessage(loc.testSent);
    } else if (result.kind === "unsupported") {
      setMessage(loc.testUnsupported);
      setFailed(true);
    } else {
      setMessage(fillDoctor(loc.testError, { detail: result.message }));
      setFailed(true);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded border border-border p-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-xs font-semibold text-text">{loc.testTitle}</h4>
        <p className="text-[10px] text-muted">{loc.testHint}</p>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <img
          src={testPagePreviewUrl(page.svg)}
          alt={loc.previewAlt}
          className="w-[200px] rounded border border-border bg-white"
        />
        <div className="flex min-w-[180px] flex-1 flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            <NumberField label={loc.widthMm} value={String(size.widthMm)} min={10} max={200} step={1} onChange={(v) => setSize((s) => ({ ...s, widthMm: Math.max(10, Math.min(200, Number(v) || 10)) }))} />
            <NumberField label={loc.heightMm} value={String(size.heightMm)} min={10} max={300} step={1} onChange={(v) => setSize((s) => ({ ...s, heightMm: Math.max(10, Math.min(300, Number(v) || 10)) }))} />
            <NumberField label={loc.dpi} value={String(size.dpi)} min={100} max={600} step={1} onChange={(v) => setSize((s) => ({ ...s, dpi: Math.max(100, Math.min(600, Number(v) || 203)) }))} />
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className={`${primaryButtonCls} ${disabledCls}`} disabled={busy} onClick={() => void print()}>
              {busy ? loc.printing : loc.printTest}
            </button>
          </div>
          {message && (
            <p role="status" className={`text-[10px] font-mono ${failed ? "text-error" : "text-green-400"}`}>
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function parseMeasured(value: string): number {
  const trimmed = value.trim();
  if (trimmed === "") return 5;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 5;
}

export function CalibrationTool({ target, loc, overrideKey, onOverrideChange }: ToolBaseProps & { overrideKey: string; onOverrideChange: (value: PrinterOverride) => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [measured, setMeasured] = useState({ left: "5", top: "5" });
  const size = useMemo(() => defaultTestSize(target.profile), [target.profile]);
  const channel = target.kind === "local" ? target.channel : undefined;
  const nativeAvailable = calibrationScript(target.profile) !== null && !(target.kind === "local" && target.channel === "gdi");
  const manualAllowed = allowManualCalibration(target.profile) || !nativeAvailable;
  const page = useMemo(() => previewTestPage(target, size, channel), [target, size, channel]);
  const measuredLeft = parseMeasured(measured.left);
  const measuredTop = parseMeasured(measured.top);
  const nextOffset = computeCalibrationOffset(
    { offsetXMm: target.override.offsetXMm, offsetYMm: target.override.offsetYMm },
    { leftMm: measuredLeft, topMm: measuredTop },
  );

  const setResult = (text: string, error = false) => setStatus({ text, error });

  const calibrateNative = async () => {
    setBusy(true);
    setStatus(null);
    const result = await runNativeCalibration(target, channel);
    setBusy(false);
    if (result.kind === "sent") setResult(loc.calNativeSent);
    else if (result.kind === "unsupported") setResult(loc.calManualHint, true);
    else setResult(fillDoctor(loc.calNativeFailed, { detail: result.message }), true);
  };

  const printPage = async () => {
    setBusy(true);
    setStatus(null);
    const result = await printTestPage(target, size, channel);
    setBusy(false);
    if (result.kind === "sent") setResult(loc.testSent);
    else if (result.kind === "unsupported") setResult(loc.testUnsupported, true);
    else setResult(fillDoctor(loc.testError, { detail: result.message }), true);
  };

  const saveAndReprint = async () => {
    setBusy(true);
    setStatus(null);
    const saved = savePrinterOverride(overrideKey, { ...target.override, ...nextOffset });
    onOverrideChange(saved);
    const updatedTarget: DoctorTarget = { ...target, override: saved };
    const result = await printTestPage(updatedTarget, size, channel);
    setBusy(false);
    if (result.kind === "sent" || result.kind === "unsupported") setResult(loc.calSaved);
    else setResult(`${loc.calSaved} ${fillDoctor(loc.testError, { detail: result.message })}`, true);
  };

  const reset = () => {
    clearPrinterOverride(overrideKey);
    onOverrideChange(emptyOverride());
    setResult(loc.calResetDone);
    setMeasured({ left: "5", top: "5" });
  };

  return (
    <div className="flex flex-col gap-3 rounded border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-text">{loc.calTitle}</h4>
        {step === 2 && (
          <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={busy} onClick={() => { setStep(1); setStatus(null); }}>
            {loc.back}
          </button>
        )}
      </div>

      {step === 1 ? (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-mono text-text">{loc.calStepLoadTitle}</span>
          <p className="text-[10px] text-muted">{loc.calStepLoadHint}</p>
          {nativeAvailable ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={busy} onClick={() => void calibrateNative()}>
                {busy ? loc.calRunningNative : loc.calRunNative}
              </button>
              <button type="button" className={`${primaryButtonCls} ${disabledCls}`} disabled={busy} onClick={() => { setStep(2); setStatus(null); }}>
                {loc.calSkipToMeasure}
              </button>
            </div>
          ) : (
            <>
              {manualAllowed && <p className="text-[10px] text-amber-400">{loc.calManualHint}</p>}
              <button type="button" className={`${primaryButtonCls} ${disabledCls} self-start`} disabled={busy} onClick={() => { setStep(2); setStatus(null); }}>
                {loc.calSkipToMeasure}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-mono text-text">{loc.calStepMeasureTitle}</span>
          <p className="text-[10px] text-muted">{loc.calStepMeasureHint}</p>
          <p className="text-[10px] text-muted">{fillDoctor(loc.calTargetMargin, { mm: page.marginMm })}</p>
          <div className="flex flex-wrap items-start gap-3">
            <img src={testPagePreviewUrl(page.svg)} alt={loc.previewAlt} className="w-[160px] rounded border border-border bg-white" />
            <div className="flex min-w-[190px] flex-1 flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <NumberField label={loc.measuredLeft} value={measured.left} min={0} max={200} step={0.1} onChange={(v) => setMeasured((m) => ({ ...m, left: v }))} />
                <NumberField label={loc.measuredTop} value={measured.top} min={0} max={200} step={0.1} onChange={(v) => setMeasured((m) => ({ ...m, top: v }))} />
              </div>
              <span className="text-[10px] font-mono text-text">
                {fillDoctor(loc.calComputed, { x: nextOffset.offsetXMm.toFixed(1), y: nextOffset.offsetYMm.toFixed(1) })}
              </span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={busy} onClick={() => void printPage()}>
                  {busy ? loc.printing : loc.calPrintPage}
                </button>
                <button type="button" className={`${primaryButtonCls} ${disabledCls}`} disabled={busy} onClick={() => void saveAndReprint()}>
                  {loc.calSaveReprint}
                </button>
                <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={busy} onClick={reset}>
                  {loc.calReset}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {status && (
        <p role="status" className={`text-[10px] font-mono ${status.error ? "text-error" : "text-green-400"}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}

function detailText(loc: PrinterDoctorStrings, detail: string | undefined): string {
  if (!detail) return "";
  return detail
    .split(", ")
    .map((part) => loc.conditions[part] ?? part)
    .join(", ");
}

export function DiagnosticsTool({ target, loc, onOpen }: ToolBaseProps) {
  const askedChannel = useLabelStore((s) => s.printTarget.localChannel);
  const dc = deviceControlStrings(useLabelStore((s) => s.locale));
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [language, setLanguage] = useState<LanguageProbeResult | null>(null);

  const run = async () => {
    setBusy(true);
    setReport(null);
    setLanguage(null);
    let languageResult: LanguageProbeResult | null = null;
    const collect = async (): Promise<DiagnosticReport> => {
      if (target.kind === "local") {
        const probe = await probeLocalPrinter(target.printer);
        return buildDiagnosticReport({
          targetKind: "local",
          profile: target.profile,
          channel: target.channel,
          askedChannel: askedChannel as LocalChannel,
          localProbe: probe,
          override: target.override,
        });
      }

      const networkProbe = await probeNetworkPrinter(target.host, target.port);
      if (networkProbe.kind === "connected") {
        // Ask the device itself whether it speaks ZPL or TSPL; a profile guess
        // is useful, but the probe catches mislabelled queues and swapped printers.
        languageResult = await probePrinterLanguage({ kind: "network", host: target.host, port: target.port });
      }
      let statusResult: Parameters<typeof buildDiagnosticReport>[0]["statusResult"];
      if (networkProbe.kind === "connected" && target.profile?.status?.query && target.profile.status.dialect === "zpl") {
        const out = await readPrinterStatus({ kind: "network", host: target.host, port: target.port });
        if (out.kind === "ok") {
          const readiness = printerReadiness(out.value.flags, out.value.status);
          statusResult = {
            kind: "ok",
            model: out.value.identity ? `${out.value.identity.model} ${out.value.identity.firmware}`.trim() : undefined,
            ready: readiness.known ? readiness.conditions.length === 0 : undefined,
            issues: [...readiness.conditions, ...readiness.warnings],
          };
        } else {
          statusResult = { kind: "failed", message: out.kind };
        }
      }
      return buildDiagnosticReport({
        targetKind: "network",
        profile: target.profile,
        networkProbe,
        override: target.override,
        statusResult,
      });
    };
    try {
      setReport(await collect());
      setLanguage(languageResult && probeAnswered(languageResult) ? languageResult : null);
    } catch {
      // Probes report transport failures as values; this only guards honest IPC errors.
    }
    setBusy(false);
  };

  const overallText = report ? (report.overall === "pass" ? loc.diagPass : report.overall === "warn" ? loc.diagWarn : loc.diagFail) : "";
  const overallCls = report?.overall === "pass" ? "text-green-400" : report?.overall === "warn" ? "text-amber-400" : "text-error";
  const statusCls: Record<DiagnosticCheck["status"], string> = {
    pass: "text-green-400",
    warn: "text-amber-400",
    fail: "text-error",
    info: "text-muted",
  };
  const statusMark: Record<DiagnosticCheck["status"], string> = { pass: "✓", warn: "!", fail: "✕", info: "·" };

  const fixButton = (check: DiagnosticCheck) => {
    if (check.fix === "test-page") {
      return (
        <button type="button" className={`${buttonCls} ${disabledCls}`} onClick={() => onOpen("test")}>
          {loc.diagFixTest}
        </button>
      );
    }
    if (check.fix === "calibrate" || check.fix === "manual-calibrate") {
      return (
        <button type="button" className={`${buttonCls} ${disabledCls}`} onClick={() => onOpen("calibrate")}>
          {loc.diagFixCalibrate}
        </button>
      );
    }
    if (check.fix === "pick-profile") return <span className="text-[10px] text-muted">{loc.diagFixProfile}</span>;
    return null;
  };

  return (
    <div className="flex flex-col gap-3 rounded border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-text">{loc.diagTitle}</h4>
        <button type="button" className={`${primaryButtonCls} ${disabledCls}`} disabled={busy} onClick={() => void run()}>
          {busy ? loc.diagRunning : loc.diagRun}
        </button>
      </div>
      {report && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <p className={`text-xs font-semibold ${overallCls}`}>{overallText}</p>
          {language && (
            <p className="text-[10px] text-muted">
              {dc.langProbeTitle}:{" "}
              <span className="font-mono text-text">
                {language.language === "zpl"
                  ? dc.langProbeZpl
                  : language.language === "tspl"
                    ? dc.langProbeTspl
                    : dc.langProbeUnknown}
              </span>
              {(language.zplReply ?? language.tsplReply) && (
                <span className="ml-1 break-all font-mono text-muted/80">
                  ({cleanPrinterReply(language.zplReply ?? language.tsplReply ?? "").slice(0, 80)})
                </span>
              )}
            </p>
          )}
          <ul className="flex flex-col gap-1.5">
            {report.checks.map((check) => {
              const messages = loc.checks[check.id];
              const text = messages[check.status] || messages.title;
              const detail = detailText(loc, check.detail);
              return (
                <li key={check.id} className="flex flex-col gap-0.5 text-[10px]">
                  <div className="flex items-start gap-2">
                    <span className={`w-3 shrink-0 font-mono ${statusCls[check.status]}`}>{statusMark[check.status]}</span>
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-text">{messages.title}</span>
                      <span className="text-muted"> — {text}</span>
                      {detail && <span className="ml-1 break-all font-mono text-muted/80">({detail})</span>}
                    </div>
                    {fixButton(check)}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}