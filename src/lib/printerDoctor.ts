import { isDesktopShell } from "./platform";
import type { LocalChannel, LocalProbe, PrinterProfile, ProfileResolution, ResolvedChannel } from "./printChannel";
import type { PrinterOverride } from "./printerOverrides";

export type NetworkProbeResult =
  | { kind: "connected" }
  | { kind: "refused" }
  | { kind: "unreachable" }
  | { kind: "invalid"; message: string };

export interface CalibrationStatus {
  kind: "ok" | "failed";
  model?: string;
  ready?: boolean;
  issues?: string[];
  message?: string;
}

export type DiagnosticStatus = "pass" | "warn" | "fail" | "info";
export type DiagnosticFix = "test-page" | "calibrate" | "manual-calibrate" | "pick-profile" | "choose-target";

export interface DiagnosticCheck {
  id: "queue" | "network" | "profile" | "channel" | "calibration" | "override" | "status";
  status: DiagnosticStatus;
  /** Evidence shown after the localized message: driver, port, profile id, offsets. */
  detail?: string;
  fix?: DiagnosticFix;
}

export interface DiagnosticReport {
  overall: "pass" | "warn" | "fail";
  checks: DiagnosticCheck[];
}

export interface DiagnosticInput {
  targetKind: "local" | "network";
  profile: PrinterProfile | null;
  channel?: ResolvedChannel;
  askedChannel?: LocalChannel;
  localProbe?: LocalProbe;
  networkProbe?: NetworkProbeResult;
  override?: PrinterOverride;
  statusResult?: CalibrationStatus;
}

const invokeCore = async <T,>(command: string, args?: Record<string, unknown>): Promise<T> => {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
};

/** TCP reachability probe without sending bytes (diagnostic only). */
export async function probeNetworkPrinter(host: string, port: number): Promise<NetworkProbeResult> {
  if (!isDesktopShell) return { kind: "unreachable" };
  try {
    return await invokeCore<NetworkProbeResult>("probe_network_printer", { host, port });
  } catch (e) {
    return { kind: "invalid", message: e instanceof Error ? e.message : String(e) };
  }
}

export interface CalibrationScript {
  protocol: "zpl" | "tspl";
  payload: string;
  bytes: Uint8Array;
}

/** Native media calibration bytes for a profile, or null when the model has no
 *  known command and the wizard should use the manual feed-button path. */
export function calibrationScript(profile: PrinterProfile | null | undefined): CalibrationScript | null {
  const calibration = profile?.calibration;
  if (!calibration?.native || calibration.commands.length === 0) return null;
  const pdl = profile?.pdl ?? [];
  const protocol = pdl.includes("zpl") ? "zpl" : pdl.includes("tspl") ? "tspl" : null;
  if (!protocol) return null;
  const sep = calibration.newline === "crlf" ? "\r\n" : "";
  const payload = calibration.commands.map((cmd) => cmd + sep).join("");
  if (!payload) return null;
  return { protocol, payload, bytes: new TextEncoder().encode(payload) };
}

export function allowManualCalibration(profile: PrinterProfile | null | undefined): boolean {
  return profile?.calibration?.fallback !== "none";
}

export function buildDiagnosticReport(input: DiagnosticInput): DiagnosticReport {
  const checks: DiagnosticCheck[] = [];
  const { profile, override } = input;

  if (input.targetKind === "local") {
    if (!input.localProbe) {
      checks.push({ id: "queue", status: "fail", fix: "choose-target" });
    } else if (!input.localProbe.exists) {
      checks.push({ id: "queue", status: "fail", detail: input.localProbe.queue, fix: "choose-target" });
    } else {
      checks.push({ id: "queue", status: "pass", detail: `${input.localProbe.driver} · ${input.localProbe.port}` });
    }
  } else if (input.networkProbe) {
    const p = input.networkProbe;
    if (p.kind === "connected") {
      checks.push({ id: "network", status: "pass" });
    } else if (p.kind === "invalid") {
      checks.push({ id: "network", status: "fail", detail: p.message, fix: "choose-target" });
    } else {
      checks.push({ id: "network", status: "fail", detail: p.kind, fix: "choose-target" });
    }
  } else {
    checks.push({ id: "network", status: "warn" });
  }

  if (profile) {
    checks.push({
      id: "profile",
      status: "pass",
      detail: `${profile.vendor} ${profile.id} · ${profile.pdl.join("/")} · ${profile.dpi.join("/")} dpi`,
    });
  } else {
    checks.push({ id: "profile", status: "warn", fix: "pick-profile" });
  }

  if (input.targetKind === "local") {
    const channel = input.channel;
    if (channel) {
      const manualMismatch =
        input.askedChannel !== undefined &&
        input.askedChannel !== "auto" &&
        profile !== null &&
        channel === "gdi" &&
        profile.pdl.some((p) => p === "zpl" || p === "tspl");
      checks.push({
        id: "channel",
        status: manualMismatch ? "warn" : "pass",
        detail: channel,
        ...(manualMismatch ? { fix: "pick-profile" as const } : {}),
      });
    }
  }

  const nativeCal = calibrationScript(profile);
  if (nativeCal) {
    checks.push({ id: "calibration", status: "pass", detail: `${nativeCal.protocol.toUpperCase()} ${nativeCal.payload.trim() || "native"}` });
  } else if (allowManualCalibration(profile)) {
    checks.push({ id: "calibration", status: "warn", fix: "manual-calibrate" });
  } else {
    checks.push({ id: "calibration", status: "info" });
  }

  if (override?.calibratedAt) {
    checks.push({
      id: "override",
      status: "pass",
      detail: `X ${override.offsetXMm.toFixed(1)} mm · Y ${override.offsetYMm.toFixed(1)} mm`,
    });
  } else {
    checks.push({ id: "override", status: "info", fix: "calibrate" });
  }

  if (input.statusResult) {
    const s = input.statusResult;
    if (s.kind === "failed") {
      checks.push({ id: "status", status: "warn", detail: s.message, fix: "test-page" });
    } else if (s.ready === false) {
      checks.push({ id: "status", status: "fail", detail: s.issues?.join(", ") || s.model, fix: "test-page" });
    } else {
      checks.push({ id: "status", status: "pass", detail: s.model });
    }
  }

  const overall = checks.some((c) => c.status === "fail")
    ? "fail"
    : checks.some((c) => c.status === "warn")
      ? "warn"
      : "pass";
  return { overall, checks };
}

export interface LocalResolution extends ProfileResolution {
  probe: LocalProbe;
}

/** Used by the UI to turn the async probes into one synchronous report input. */
export function describeResolution(resolution: ProfileResolution): Pick<DiagnosticInput, "profile" | "channel"> {
  return { profile: resolution.profile, channel: resolution.channel };
}