import { isDesktopShell } from "./platform";

/** The three ways a label reaches a device; `auto` lets the profile table decide. */
export type LocalChannel = "auto" | "native" | "raw" | "gdi";
export type ResolvedChannel = Exclude<LocalChannel, "auto">;

export interface ProfileDefaults {
  speed?: number;
  density?: number;
  widthMm?: number;
  heightMm?: number;
  gapMm?: number;
  offsetXMm?: number;
  offsetYMm?: number;
}

export interface ProfileCalibration {
  native: boolean;
  commands: string[];
  newline: "none" | "crlf";
  fallback: "manual" | "none";
}

export interface ProfileStatusSupport {
  dialect: "zpl" | "tspl" | "none";
  query: boolean;
}

/** Mirrors the Rust `Profile` DTO (src-tauri/src/profiles/mod.rs). */
export interface PrinterProfile {
  id: string;
  vendor: string;
  pdl: string[];
  dpi: number[];
  maxWidthMm: number;
  features: { cutter: boolean; peeler: boolean; blackMark: boolean; rfid: boolean };
  port: { raw: number; usb: boolean };
  rawPassthrough: boolean;
  defaults?: ProfileDefaults;
  calibration?: ProfileCalibration;
  status?: ProfileStatusSupport;
  quirks?: string[];
  notes?: string;
}

export interface ProfileResolution {
  profile: PrinterProfile | null;
  channel: ResolvedChannel;
  reason: string;
}

/** What the spooler knows about one queue. */
export interface LocalProbe {
  exists: boolean;
  queue: string;
  driver: string;
  port: string;
  portKind: "usb" | "network" | "wsd" | "legacy" | "local" | "none";
}

const invokeCore = async <T,>(command: string, args?: Record<string, unknown>): Promise<T> => {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
};

/** The embedded device table. The web build has no shell, so it offers none. */
export async function listProfiles(): Promise<PrinterProfile[]> {
  if (!isDesktopShell) return [];
  try {
    return await invokeCore<PrinterProfile[]>("list_profiles");
  } catch {
    return [];
  }
}

/** Resolves a queue against the table; `manual` overrides the match. */
export async function resolvePrinterProfile(printer: string, manual?: string): Promise<ProfileResolution> {
  if (!printer) return { profile: null, channel: "native", reason: "no-printer" };
  if (!isDesktopShell) return { profile: null, channel: "native", reason: "web" };
  return invokeCore<ProfileResolution>("resolve_printer_profile", { printer, manual: manual || null });
}

export async function probeLocalPrinter(printer: string): Promise<LocalProbe> {
  if (!isDesktopShell) return { exists: false, queue: printer, driver: "", port: "", portKind: "none" };
  return invokeCore<LocalProbe>("probe_local_printer", { printer });
}

/** The channel the user asked for, with `auto` resolved by the profile table. */
export function pickChannel(asked: LocalChannel, resolved: ResolvedChannel): ResolvedChannel {
  return asked === "auto" ? resolved : asked;
}

/** A human reason for the job log: `profile:qr588` / `manual:qr588` / `no-profile`. */
export function channelReason(asked: LocalChannel, resolution: ProfileResolution): string {
  if (asked !== "auto") return `manual:${asked}`;
  return resolution.reason;
}
