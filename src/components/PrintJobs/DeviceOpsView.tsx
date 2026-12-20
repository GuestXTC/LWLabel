import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { DeviceOpsProfile } from "@lwlabel/core/lib/deviceOps";
import { computeDeviceOps } from "@lwlabel/core/lib/deviceOps";
import type { OpsTelemetry } from "@lwlabel/core/lib/deviceOps";
import { useLabelStore } from "../../store/labelStore";
import { deviceOpsStrings } from "../../locales/deviceOpsStrings";
import { loadDeviceOpsProfile, saveDeviceOpsProfile } from "../../lib/deviceOpsStore";
import { readPrintLog, type PrintLogEntry } from "../../lib/printAudit";
import { readPrinterOpsTelemetry } from "../../lib/printerOps";
import { printQueue } from "../../lib/printQueue";
import { queryKeyFor, resolveQueryTarget } from "../../lib/printTarget";

const numValue = (v: number | undefined): string => (v === undefined ? "" : String(v));
const parseNum = (raw: string): number | undefined => {
  if (raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const fmt = (n: number | undefined, digits = 2): string =>
  n === undefined ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: digits });

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        value={numValue(value)}
        placeholder={placeholder}
        onChange={(e) => onChange(parseNum(e.target.value))}
        className="w-full rounded border border-border bg-surface px-2 py-1 text-xs text-text"
      />
    </label>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border bg-surface px-3 py-2">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-0.5 text-sm font-medium text-text">{value}</div>
    </div>
  );
}

/** Device operations: consumable budgets, cost from the local print log, remote ~HQ health and queue. */
export function DeviceOpsView() {
  const locale = useLabelStore((s) => s.locale);
  const printTarget = useLabelStore((s) => s.printTarget);
  const labelHeightMm = useLabelStore((s) => s.label.heightMm);
  const t = useMemo(() => deviceOpsStrings(locale), [locale]);
  const targetKey = useMemo(() => queryKeyFor(printTarget) || "default", [printTarget]);
  const [profileState, setProfileState] = useState<{ key: string; profile: DeviceOpsProfile }>(() => ({
    key: targetKey,
    profile: loadDeviceOpsProfile(targetKey),
  }));
  // A different printer target reads its own stored profile without a sync effect.
  const profile = profileState.key === targetKey ? profileState.profile : loadDeviceOpsProfile(targetKey);
  const [savedKey, setSavedKey] = useState("");
  const saved = savedKey === targetKey;
  const [logs, setLogs] = useState<PrintLogEntry[]>([]);
  const [telemetry, setTelemetry] = useState<OpsTelemetry | null>(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [remoteError, setRemoteError] = useState("");
  const [step, setStep] = useState("");
  const queue = useSyncExternalStore(printQueue.subscribe, printQueue.getSnapshot, printQueue.getSnapshot);

  useEffect(() => {
    let alive = true;
    void readPrintLog(200).then((rows) => {
      if (alive) setLogs(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  const printedFromLog = useMemo(
    () => logs.filter((e) => e.result === "sent").reduce((sum, e) => sum + (e.copies ?? 1), 0),
    [logs],
  );
  const effectiveProfile: DeviceOpsProfile = useMemo(
    () => ({ ribbonMmPerLabel: labelHeightMm + 3, ...profile }),
    [profile, labelHeightMm],
  );
  const totals = useMemo(() => computeDeviceOps(effectiveProfile, printedFromLog), [effectiveProfile, printedFromLog]);
  const currency = profile.currency ?? "¥";
  const activeQueue = queue.filter((j) => j.status !== "done");
  const recentJobs = logs.slice(0, 8);

  const patch = (next: Partial<DeviceOpsProfile>) => {
    setProfileState({ key: targetKey, profile: { ...profile, ...next } });
    setSavedKey("");
  };

  const onSave = () => {
    saveDeviceOpsProfile(targetKey, profile);
    setSavedKey(targetKey);
  };

  const queryRemote = async () => {
    const resolved = resolveQueryTarget(printTarget);
    if ("failure" in resolved) {
      setRemoteError(t.remoteUnavailable);
      return;
    }
    setRemoteBusy(true);
    setRemoteError("");
    setStep("");
    try {
      const outcome = await readPrinterOpsTelemetry(resolved.target, setStep);
      if (outcome.kind === "ok") setTelemetry(outcome.value);
      else setRemoteError(outcome.kind === "error" ? outcome.message : outcome.kind);
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : String(e));
    }
    setRemoteBusy(false);
  };

  return (
    <div className="flex flex-col gap-4 overflow-auto px-4 py-4 text-xs">
      <h3 className="text-sm font-medium text-text">{t.title}</h3>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Metric label={t.printed} value={fmt(totals.printedLabels, 0)} />
        <Metric label={t.labelsRemaining} value={fmt(totals.labelsRemaining, 0)} />
        <Metric label={t.ribbonRemaining} value={totals.ribbonRemainingM === undefined ? "—" : `${fmt(totals.ribbonRemainingM)} m`} />
        <Metric
          label={t.headLife}
          value={
            totals.headLifeUsedPct === undefined
              ? "—"
              : `${fmt(totals.headLifeUsedPct, 1)}% · ${fmt(totals.headLabelsRemaining, 0)} ${t.headRemaining}`
          }
        />
        <Metric label={t.costPerLabel} value={totals.costPerLabel === undefined ? "—" : `${currency}${fmt(totals.costPerLabel, 4)}`} />
        <Metric label={t.totalCost} value={totals.totalCost === undefined ? "—" : `${currency}${fmt(totals.totalCost)}`} />
      </div>
      <p className="text-[11px] text-muted">{t.fromLog}</p>

      <section className="flex flex-col gap-2 border-t border-border pt-3">
        <h4 className="font-medium text-text">{t.profile}</h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label={t.labelRollCount} value={profile.labelRollCount} onChange={(v) => patch({ labelRollCount: v })} />
          <Field label={t.labelRollCost} value={profile.labelRollCost} onChange={(v) => patch({ labelRollCost: v })} />
          <Field label={t.ribbonLengthM} value={profile.ribbonLengthM} onChange={(v) => patch({ ribbonLengthM: v })} />
          <Field label={t.ribbonCost} value={profile.ribbonCostPerRoll} onChange={(v) => patch({ ribbonCostPerRoll: v })} />
          <Field label={`${t.pitchMm} (${labelHeightMm + 3})`} value={profile.ribbonMmPerLabel} onChange={(v) => patch({ ribbonMmPerLabel: v })} />
          <Field label={t.headLifeLabels} value={profile.headLifeLabels} onChange={(v) => patch({ headLifeLabels: v })} />
          <Field label={t.baseline} value={profile.baselineLabels} onChange={(v) => patch({ baselineLabels: v })} />
          <label className="flex flex-col gap-1 text-xs text-muted">
            <span>{t.currency}</span>
            <input
              type="text"
              value={profile.currency ?? ""}
              placeholder="¥"
              onChange={(e) => patch({ currency: e.target.value })}
              className="w-full rounded border border-border bg-surface px-2 py-1 text-xs text-text"
            />
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onSave} className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2">
            {t.save}
          </button>
          {saved && <span className="text-emerald-600">{t.saved}</span>}
        </div>
      </section>

      <section className="flex flex-col gap-2 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-medium text-text">{t.remote}</h4>
          <button
            type="button"
            disabled={remoteBusy}
            onClick={() => void queryRemote()}
            className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
          >
            {remoteBusy ? `${t.remoteQuery}… ${step}` : t.remoteQuery}
          </button>
        </div>
        {remoteError && <p className="text-rose-600">{remoteError}</p>}
        {telemetry && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Metric label={t.odometer} value={telemetry.odometer === undefined ? "—" : fmt(telemetry.odometer, 1)} />
            <Metric label={t.printheadReading} value={telemetry.printheadLife === undefined ? "—" : fmt(telemetry.printheadLife, 0)} />
            <Metric label={t.alerts} value={telemetry.alerts.length === 0 ? t.none : telemetry.alerts.join(" · ")} />
            <Metric label={t.maintenanceInfo} value={telemetry.info.length === 0 ? t.none : telemetry.info.join(" · ")} />
          </div>
        )}
        {telemetry?.raw && (
          <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded border border-border bg-surface-2 p-2 font-mono text-[10px] text-muted">{telemetry.raw}</pre>
        )}
      </section>

      <section className="flex flex-col gap-2 border-t border-border pt-3">
        <h4 className="font-medium text-text">{t.queue}</h4>
        <div className="text-[11px] text-muted">
          {queue.length} · {activeQueue.length === 0 ? t.queueEmpty : `${activeQueue[0]?.status} (${activeQueue[0]?.title})`}
        </div>
        <h4 className="font-medium text-text">{t.recentJobs}</h4>
        {recentJobs.length === 0 ? (
          <p className="text-[11px] text-muted">{t.noJobs}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {recentJobs.map((job, i) => (
              <li key={`${job.ts}-${i}`} className="flex justify-between gap-2 rounded border border-border px-2 py-1">
                <span className="truncate text-text">{job.fileName ?? job.target}</span>
                <span className={job.result === "sent" ? "text-emerald-600" : "text-rose-600"}>
                  {job.result} · {job.copies ?? 1}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}