import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { CheckCircleIcon, ComputerDesktopIcon, PrinterIcon, XCircleIcon } from "@heroicons/react/16/solid";
import { useLabelStore } from "../../store/labelStore";
import { useLocalPrinters } from "../../hooks/usePrintDevices";
import { printReach } from "../../lib/printReach";
import {
  listProfiles,
  pickChannel,
  resolvePrinterProfile,
  type PrinterProfile,
  type ProfileResolution,
} from "../../lib/printChannel";
import { getPrinterOverride, localPrinterOverrideKey } from "../../lib/printerOverrides";
import { previewTestPage, printTestPage, targetProtocol, type DoctorTarget } from "../../lib/printerPrintActions";
import { testPagePreviewUrl } from "../../lib/printerTestPage";
import {
  PAPER_MAX_MM,
  PAPER_MIN_MM,
  PAPER_PRESETS,
  dpmmForDpi,
  matchPaperPreset,
  parsePaperSide,
  type PaperPreset,
} from "../../lib/printerSetupPresets";
import { getDocuments, newDocument, subscribeDocuments } from "../../lib/documentTabs";
import { formatTemplate } from "../../lib/formatTemplate";
import { printerSetupStrings } from "../../locales/printerSetupStrings";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { Select } from "../ui/Select";
import { buttonCls, disabledCls, inputCls, labelCls, primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";

interface SendResult {
  sig: string;
  ok: boolean;
  text: string;
}

const protocolLabel = (protocol: "zpl" | "tspl" | "raster", s: ReturnType<typeof printerSetupStrings>): string =>
  protocol === "tspl" ? s.protocolTSPL : protocol === "zpl" ? s.protocolZPL : s.protocolRaster;

/**
 * First-run printer setup: pick a detected local printer, confirm its model
 * preset (protocol / resolution) and label paper size, then print the
 * built-in test page to prove the whole path before designing anything.
 * Every choice is written straight to the persisted print target, so leaving
 * the wizard at any point keeps what was already chosen.
 */
export function PrinterSetupWizard() {
  const titleId = useId();
  const subtitleId = useId();
  const locale = useLabelStore((s) => s.locale);
  const s = useMemo(() => printerSetupStrings(locale), [locale]);
  const printer = useLabelStore((st) => st.printTarget.localPrinter);
  const localChannel = useLabelStore((st) => st.printTarget.localChannel);
  const profileId = useLabelStore((st) => st.printTarget.profileId);
  const setPrintTarget = useLabelStore((st) => st.setPrintTarget);
  const completePrinterSetup = useLabelStore((st) => st.completePrinterSetup);
  const closePrinterSetup = useLabelStore((st) => st.closePrinterSetup);
  const setPrinterSettingsTab = useLabelStore((st) => st.setPrinterSettingsTab);

  const local = useLocalPrinters(printReach.desktop);
  const activePrinter = local.selectedId || printer;
  const selectedDevice = local.devices.find((d) => d.system_name === activePrinter);

  const documents = useSyncExternalStore(subscribeDocuments, getDocuments, getDocuments);
  const noDocument = documents.tabs.length === 0;

  const [profiles, setProfiles] = useState<PrinterProfile[]>([]);
  // The resolution carries the printer/profile key it answered for, so a
  // previous printer's model never flashes while the next one is resolving.
  const [answer, setAnswer] = useState<{ key: string; resolution: ProfileResolution | null } | null>(null);

  const [width, setWidth] = useState("50");
  const [height, setHeight] = useState("40");
  const [applyPaper, setApplyPaper] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  useEffect(() => {
    let alive = true;
    void listProfiles().then(
      (list) => {
        if (alive) setProfiles(list);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);

  const resolveKey = `${activePrinter}\u0000${profileId}`;
  useEffect(() => {
    if (!activePrinter) return;
    let alive = true;
    void resolvePrinterProfile(activePrinter, profileId || undefined).then(
      (r) => {
        if (alive) setAnswer({ key: resolveKey, resolution: r });
      },
      () => {
        if (alive) setAnswer({ key: resolveKey, resolution: null });
      },
    );
    return () => {
      alive = false;
    };
  }, [activePrinter, profileId, resolveKey]);

  const resolved = answer?.key === resolveKey ? answer.resolution : null;
  const resolving = !!activePrinter && answer?.key !== resolveKey;

  // A send result only describes the printer/size/channel it was sent with;
  // changing any of them hides the previous message without an effect.
  const sendSig = `${resolveKey}\u0000${width}\u0000${height}\u0000${localChannel}`;
  const visibleResult = result?.sig === sendSig ? result : null;

  const profile = resolved?.profile ?? null;
  const profileMaxWidth = profile?.maxWidthMm;
  const widthNum = parsePaperSide(width);
  const heightNum = parsePaperSide(height);
  const sizeValid = widthNum !== null && heightNum !== null;
  const activePresetId = widthNum !== null && heightNum !== null ? matchPaperPreset(widthNum, heightNum)?.id : undefined;
  const presetActive = (preset: PaperPreset): boolean => activePresetId === preset.id;

  const choosePreset = (preset: PaperPreset) => {
    setWidth(String(preset.widthMm));
    setHeight(String(preset.heightMm));
  };

  const choosePrinter = (id: string) => {
    setPrintTarget({ transport: "local", localPrinter: id });
  };

  const channel = pickChannel(localChannel, resolved?.channel ?? "native");
  const overrideKey = activePrinter ? localPrinterOverrideKey(activePrinter) : "";
  const target: DoctorTarget | null =
    activePrinter && resolved
      ? {
          kind: "local",
          printer: activePrinter,
          profile,
          channel,
          override: getPrinterOverride(overrideKey),
        }
      : null;

  const dpi = profile?.dpi?.[0] ?? 203;
  const protocol = target ? targetProtocol(target, channel) : null;
  const size = sizeValid ? { widthMm: widthNum, heightMm: heightNum, dpi } : null;
  const page = target && size ? previewTestPage(target, size, channel) : null;

  const printTest = async () => {
    if (!target || !size) return;
    const sig = sendSig;
    setBusy(true);
    setResult(null);
    const r = await printTestPage(target, size, channel);
    setBusy(false);
    if (r.kind === "sent") {
      setResult({ sig, ok: true, text: formatTemplate(s.testSent, { printer: selectedDevice?.name ?? activePrinter }) });
    } else if (r.kind === "unsupported") {
      setResult({ sig, ok: false, text: s.testUnsupported });
    } else {
      setResult({ sig, ok: false, text: formatTemplate(s.testError, { detail: r.message }) });
    }
  };

  const finish = (createBlank: boolean) => {
    if (createBlank && noDocument && sizeValid) {
      newDocument({ widthMm: widthNum, heightMm: heightNum, dpmm: dpmmForDpi(dpi) }, "");
    }
    completePrinterSetup();
  };

  const openFullSettings = () => {
    closePrinterSetup();
    setPrinterSettingsTab("printTarget");
  };

  const profileDescription = resolving
    ? s.profileResolving
    : !activePrinter
      ? s.profileNoPrinter
      : profile
        ? formatTemplate(s.profileDetected, { profile: `${profile.vendor} ${profile.id}` })
        : s.profileNone;

  return (
    <DialogShell
      onClose={() => finish(false)}
      labelledBy={titleId}
      describedBy={subtitleId}
      portal
      boxClassName="flex max-h-[92vh] w-[min(680px,94vw)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-float"
    >
      <DialogHeader
        titleId={titleId}
        subtitleId={subtitleId}
        title={s.title}
        subtitle={s.subtitle}
        onClose={() => finish(false)}
        closeLabel={s.close}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
        {/* 1 · Printer */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className={sectionHeadingCls}>{s.printerHeading}</h3>
            <button
              type="button"
              className={`${buttonCls} ${disabledCls} inline-flex items-center gap-1.5`}
              disabled={local.loading}
              onClick={() => void local.refresh()}
            >
              {local.loading ? s.detecting : s.refresh}
            </button>
          </div>
          <span className="text-[10px] leading-snug text-muted">{s.printerHint}</span>

          {local.error ? (
            <p role="alert" className="text-[11px] font-mono text-error">
              {formatTemplate(s.printerError, { detail: local.error })}
            </p>
          ) : local.loading && local.devices.length === 0 ? (
            <p className="text-[11px] text-muted">{s.detecting}</p>
          ) : local.devices.length === 0 ? (
            <div className="flex items-start gap-2 rounded-lg border border-dashed border-border bg-surface-2/60 p-3">
              <PrinterIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-text">{s.noPrinters}</span>
                <span className="text-[10px] leading-snug text-muted">{s.noPrintersHint}</span>
              </div>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {local.devices.map((device) => {
                const active = device.system_name === activePrinter;
                return (
                  <li key={device.system_name}>
                    <button
                      type="button"
                      aria-pressed={active}
                      data-printer={device.system_name}
                      onClick={() => choosePrinter(device.system_name)}
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? "border-accent/50 bg-accent/10 text-accent"
                          : "border-border bg-surface-2 text-text hover:border-accent/40 hover:bg-accent-dim"
                      }`}
                    >
                      <ComputerDesktopIcon className="h-4 w-4 shrink-0" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[12px]">{device.name || device.system_name}</span>
                        <span className="truncate font-mono text-[10px] opacity-70">
                          {[device.system_name, device.driver_name].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {active && <CheckCircleIcon className="h-4 w-4 shrink-0" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {activePrinter && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1">
                <span className={labelCls}>{s.profileLabel}</span>
                <Select<string>
                  value={profileId}
                  onChange={(next) => setPrintTarget({ profileId: next })}
                  groups={[
                    {
                      options: [
                        { value: "", label: s.profileAutoOption },
                        ...profiles.map((p) => ({
                          value: p.id,
                          label: `${p.vendor} ${p.id}`,
                          badge: p.pdl.join("/"),
                        })),
                      ],
                    },
                  ]}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className={labelCls}>{s.channelLabel}</span>
                <Select<string>
                  value={localChannel}
                  onChange={(next) => setPrintTarget({ localChannel: next as typeof localChannel })}
                  groups={[
                    {
                      options: [
                        { value: "auto", label: s.channelAuto },
                        { value: "native", label: s.channelNative },
                        { value: "raw", label: s.channelRaw },
                        { value: "gdi", label: s.channelGdi },
                      ],
                    },
                  ]}
                />
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <span className="text-text">{profileDescription}</span>
            {protocol && (
              <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                {protocolLabel(protocol, s)} · {dpi} dpi
              </span>
            )}
          </div>
        </section>

        {/* 2 · Label paper */}
        <section className="flex flex-col gap-2">
          <h3 className={sectionHeadingCls}>{s.paperHeading}</h3>
          <span className="text-[10px] leading-snug text-muted">{s.paperHint}</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {PAPER_PRESETS.map((preset) => {
              const active = presetActive(preset);
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  data-paper-preset={preset.id}
                  onClick={() => choosePreset(preset)}
                  className={`flex flex-col items-start gap-0.5 rounded-md border px-2.5 py-2 text-left text-[11px] transition-colors ${
                    active
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-border bg-surface-2 text-text hover:border-accent/40 hover:bg-accent-dim"
                  }`}
                >
                  <span className="font-mono tabular-nums">
                    {preset.widthMm} × {preset.heightMm} mm
                  </span>
                </button>
              );
            })}
          </div>
          <div className="grid max-w-sm grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
            <label className="flex min-w-0 flex-col gap-1">
              <span className={labelCls}>{s.width}</span>
              <input
                type="number"
                inputMode="decimal"
                min={PAPER_MIN_MM}
                max={PAPER_MAX_MM}
                step={0.5}
                value={width}
                aria-invalid={widthNum === null}
                aria-label={s.width}
                onChange={(e) => setWidth(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className={labelCls}>{s.height}</span>
              <input
                type="number"
                inputMode="decimal"
                min={PAPER_MIN_MM}
                max={PAPER_MAX_MM}
                step={0.5}
                value={height}
                aria-invalid={heightNum === null}
                aria-label={s.height}
                onChange={(e) => setHeight(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>
          {!sizeValid && (
            <p role="alert" className="text-[11px] text-warning">
              {formatTemplate(s.invalidSize, { min: String(PAPER_MIN_MM), max: String(PAPER_MAX_MM) })}
            </p>
          )}
          {sizeValid && profileMaxWidth !== undefined && widthNum !== null && widthNum > profileMaxWidth && (
            <p role="status" className="text-[11px] text-warning">
              {formatTemplate(s.tooWide, { max: String(profileMaxWidth), width: String(widthNum) })}
            </p>
          )}
          {noDocument && sizeValid && (
            <label className="flex items-center gap-2 text-[11px] text-text">
              <input type="checkbox" checked={applyPaper} onChange={(e) => setApplyPaper(e.target.checked)} />
              {s.applyPaper}
            </label>
          )}
        </section>

        {/* 3 · Test page */}
        <section className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <h3 className={sectionHeadingCls}>{s.testHeading}</h3>
          <span className="text-[10px] leading-snug text-muted">{s.testHint}</span>
          <div className="flex flex-wrap items-start gap-3">
            {page ? (
              <img
                src={testPagePreviewUrl(page.svg)}
                alt={s.previewAlt}
                className="w-[180px] rounded border border-border bg-white"
              />
            ) : (
              <div className="flex h-[110px] w-[180px] items-center justify-center rounded border border-dashed border-border text-[10px] text-muted">
                <PrinterIcon className="h-5 w-5 opacity-50" />
              </div>
            )}
            <div className="flex min-w-[180px] flex-1 flex-col gap-2">
              <button
                type="button"
                className={`${primaryButtonCls} self-start`}
                disabled={busy || !target || !size}
                onClick={() => void printTest()}
              >
                {busy ? s.printing : s.printTest}
              </button>
              {visibleResult && (
                <p
                  role="status"
                  className={`flex items-start gap-1.5 text-[11px] ${visibleResult.ok ? "text-green-400" : "text-error"}`}
                >
                  {visibleResult.ok ? (
                    <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <XCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{visibleResult.text}</span>
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={openFullSettings}
          className="text-[11px] text-muted transition-colors hover:text-accent"
        >
          {s.openSettings} →
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => finish(false)}
            className="px-3 py-1.5 text-xs font-mono text-muted transition-colors hover:text-text"
          >
            {s.skip}
          </button>
          <button type="button" className={primaryButtonCls} onClick={() => finish(applyPaper)}>
            {noDocument && applyPaper && sizeValid ? s.doneAndStart : s.done}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}

