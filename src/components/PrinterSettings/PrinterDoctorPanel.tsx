import { useEffect, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { listProfiles, type PrinterProfile, type ResolvedChannel } from "../../lib/printChannel";
import { getPrinterOverride, networkPrinterOverrideKey, type PrinterOverride } from "../../lib/printerOverrides";
import { printerDoctorStringsFor } from "../../locales/printerDoctorStrings";
import type { DoctorTarget } from "../../lib/printerPrintActions";
import { buttonCls, disabledCls, labelCls, primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";
import { Select } from "../ui/Select";
import { CalibrationTool, DiagnosticsTool, TestPageTool, type DoctorTool } from "./PrinterDoctorTools";
import { CompatibilityLabPanel } from "./CompatibilityLabPanel";

export type DoctorTargetBase =
  | { kind: "local"; printer: string; profile: PrinterProfile | null; channel: ResolvedChannel }
  | { kind: "network"; host: string; port: number; profile: PrinterProfile | null };

interface Props {
  base: DoctorTargetBase;
  overrideKey: string;
}

/** Profile card + the three doctor tools. Shared by the Windows queue and raw
 *  TCP sections; the parent resolves the profile and supplies the stable key. */
export function PrinterDoctorPanel({ base, overrideKey }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const loc = printerDoctorStringsFor(locale);
  const [override, setOverride] = useState<PrinterOverride>(() => getPrinterOverride(overrideKey));
  const [tool, setTool] = useState<DoctorTool | null>(null);

  const [prevKey, setPrevKey] = useState(overrideKey);
  if (prevKey !== overrideKey) {
    setPrevKey(overrideKey);
    setOverride(getPrinterOverride(overrideKey));
    setTool(null);
  }

  const target: DoctorTarget =
    base.kind === "local" ? { ...base, override } : { ...base, override };
  const profile = base.profile;
  const calibrated = Boolean(override.calibratedAt);
  const channel = base.kind === "local" ? base.channel : undefined;

  return (
    <section className="flex flex-col gap-2 rounded-md border border-border p-3">
      <div className="flex flex-col gap-0.5">
        <h3 className={sectionHeadingCls}>{loc.title}</h3>
        <span className="text-[10px] text-muted">{loc.subtitle}</span>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[10px]">
        <span className={labelCls}>{loc.profile}</span>
        <span className="font-mono text-text">
          {profile ? `${profile.vendor} ${profile.id}` : loc.noProfile}
        </span>
        <span className={labelCls}>{loc.protocol}</span>
        <span className="font-mono text-text">
          {profile ? `${profile.pdl.join("/").toUpperCase()} · ${profile.dpi.join("/")} dpi` : "GDI"}
          {profile?.calibration?.native && profile.calibration.commands.length > 0 ? ` · ${loc.calibrationNative}` : ` · ${loc.calibrationManual}`}
        </span>
        {channel && (
          <>
            <span className={labelCls}>{loc.channel}</span>
            <span className="font-mono text-text">{channel}</span>
          </>
        )}
        <span className={labelCls}>{calibrated ? loc.calibrated : loc.uncalibrated}</span>
        <span className="font-mono text-text">
          X {override.offsetXMm.toFixed(1)} mm · Y {override.offsetYMm.toFixed(1)} mm
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={tool === "test"} onClick={() => setTool(tool === "test" ? null : "test")}>
          {loc.actionTest}
        </button>
        <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={tool === "calibrate"} onClick={() => setTool(tool === "calibrate" ? null : "calibrate")}>
          {loc.actionCalibrate}
        </button>
        <button type="button" className={`${primaryButtonCls} ${disabledCls}`} disabled={tool === "diagnose"} onClick={() => setTool(tool === "diagnose" ? null : "diagnose")}>
          {loc.actionDiagnose}
        </button>
        {tool && (
          <button type="button" className={buttonCls} onClick={() => setTool(null)}>
            {loc.close}
          </button>
        )}
      </div>

      {tool === "test" && <TestPageTool key={profile?.id ?? "generic"} target={target} loc={loc} onOpen={setTool} />}
      {tool === "calibrate" && (
        <CalibrationTool target={target} loc={loc} onOpen={setTool} overrideKey={overrideKey} onOverrideChange={setOverride} />
      )}
      {tool === "diagnose" && <DiagnosticsTool target={target} loc={loc} onOpen={setTool} />}
      <CompatibilityLabPanel />
    </section>
  );
}

/** Raw TCP target: profile selection is optional; generic ZPL covers unknown devices. */
export function NetworkPrinterDoctor({ host, port }: { host: string; port: number }) {
  const locale = useLabelStore((s) => s.locale);
  const loc = printerDoctorStringsFor(locale);
  const [profiles, setProfiles] = useState<PrinterProfile[]>([]);
  const [profileId, setProfileId] = useState("");

  useEffect(() => {
    let alive = true;
    void listProfiles().then((list) => {
      if (alive) setProfiles(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  const targetKey = `${host.trim()}:${port}`;
  const [prevTargetKey, setPrevTargetKey] = useState(targetKey);
  if (prevTargetKey !== targetKey) {
    setPrevTargetKey(targetKey);
    setProfileId("");
  }

  if (!host.trim()) return null;
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  return (
    <div className="flex flex-col gap-2">
      <div className="max-w-md flex flex-col gap-1">
        <span className={labelCls}>{loc.profile}</span>
        <Select<string>
          value={profileId}
          onChange={setProfileId}
          groups={[
            {
              options: [
                { value: "", label: loc.noProfile },
                ...profiles.map((p) => ({ value: p.id, label: `${p.vendor} ${p.id}`, badge: p.pdl.join("/") })),
              ],
            },
          ]}
        />
      </div>
      <PrinterDoctorPanel
        base={{ kind: "network", host: host.trim(), port, profile }}
        overrideKey={networkPrinterOverrideKey(host, port)}
      />
    </div>
  );
}