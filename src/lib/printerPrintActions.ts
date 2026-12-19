import type { LocalChannel, PrinterProfile, ResolvedChannel } from "./printChannel";
import type { PrinterOverride } from "./printerOverrides";
import { calibrationScript } from "./printerDoctor";
import { buildTestPage, type TestPage } from "./printerTestPage";
import { zplFromMono } from "./printerOverrides";
import { packDibRows } from "./localBitmap";
import { sendGdiLocal, sendRawLocal, sendZplLocal, type LocalPrintResult } from "./localPrint";
import { sendRawViaNetwork, sendViaNetwork } from "./zebraPrint";
import { tsplFromMono } from "./tspl";

export interface DoctorTestSize {
  widthMm: number;
  heightMm: number;
  dpi: number;
}

export type DoctorTarget =
  | {
      kind: "local";
      printer: string;
      profile: PrinterProfile | null;
      channel: ResolvedChannel;
      override: PrinterOverride;
    }
  | {
      kind: "network";
      host: string;
      port: number;
      profile: PrinterProfile | null;
      override: PrinterOverride;
    };

export type DoctorActionResult =
  | { kind: "sent" }
  | { kind: "unsupported" }
  | { kind: "error"; message: string };

export function defaultTestSize(profile: PrinterProfile | null | undefined): DoctorTestSize {
  return {
    widthMm: profile?.defaults?.widthMm ?? 50,
    heightMm: profile?.defaults?.heightMm ?? 40,
    dpi: profile?.dpi?.[0] ?? 203,
  };
}

export function targetProtocol(target: DoctorTarget, channel?: LocalChannel): "zpl" | "tspl" | "raster" {
  const pdl = target.profile?.pdl ?? [];
  if (target.kind === "local") {
    if (channel === "gdi" || (channel === "auto" && !pdl.length)) return "raster";
    if (pdl.includes("tspl") && !pdl.includes("zpl")) return "tspl";
    if (pdl.includes("zpl")) return "zpl";
    return "raster";
  }
  return pdl.includes("tspl") && !pdl.includes("zpl") ? "tspl" : "zpl";
}

/** Builds the exact test-label raster and SVG preview for a target. */
export function previewTestPage(target: DoctorTarget, size: DoctorTestSize, channel?: LocalChannel): TestPage {
  const protocol = targetProtocol(target, channel);
  return buildTestPage({
    ...size,
    profileLabel: target.profile ? `${target.profile.vendor}-${target.profile.id}` : "GENERIC",
    protocol,
    offsetXMm: target.override.offsetXMm,
    offsetYMm: target.override.offsetYMm,
  });
}

function localError(result: LocalPrintResult): DoctorActionResult {
  return result.kind === "sent" ? { kind: "sent" } : { kind: "error", message: result.message };
}

async function networkResult(result: Awaited<ReturnType<typeof sendViaNetwork>>): Promise<DoctorActionResult> {
  switch (result.kind) {
    case "sent":
      return { kind: "sent" };
    case "responded":
      return result.status >= 200 && result.status < 300
        ? { kind: "sent" }
        : { kind: "error", message: `HTTP ${result.status}` };
    case "no_response":
      return { kind: "sent" };
    default:
      return { kind: "error", message: result.kind };
  }
}

/** Prints the diagnostic label through the selected channel. The raster already
 *  carries the stored calibration offset, so the user sees the corrected result. */
export async function printTestPage(target: DoctorTarget, size: DoctorTestSize, channel?: LocalChannel): Promise<DoctorActionResult> {
  const page = previewTestPage(target, size, channel);
  const protocol = targetProtocol(target, channel);
  if (target.kind === "local") {
    if (protocol === "raster") {
      const packed = packDibRows(page.raster);
      return localError(await sendGdiLocal(target.printer, packed, page.raster.width, page.raster.height, page.dpi));
    }
    if (protocol === "tspl") {
      const density = target.override.density ?? target.profile?.defaults?.density ?? 8;
      const gapMm = target.profile?.defaults?.gapMm ?? 2;
      const bytes = tsplFromMono(page.raster, { widthMm: size.widthMm, heightMm: size.heightMm, gapMm, density, copies: 1 });
      return localError(await sendRawLocal(target.printer, bytes));
    }
    return localError(await sendZplLocal(target.printer, zplFromMono(page.raster)));
  }
  if (protocol === "tspl") {
    const density = target.override.density ?? target.profile?.defaults?.density ?? 8;
    const gapMm = target.profile?.defaults?.gapMm ?? 2;
    const bytes = tsplFromMono(page.raster, { widthMm: size.widthMm, heightMm: size.heightMm, gapMm, density, copies: 1 });
    return networkResult(await sendRawViaNetwork(target.host, target.port, bytes));
  }
  return networkResult(await sendViaNetwork(target.host, target.port, zplFromMono(page.raster)));
}

/** Sends the profile's native media-sensor calibration command(s). */
export async function runNativeCalibration(target: DoctorTarget, channel?: LocalChannel): Promise<DoctorActionResult> {
  if (target.kind === "local" && channel === "gdi") return { kind: "unsupported" };
  const script = calibrationScript(target.profile);
  if (!script) return { kind: "unsupported" };
  if (target.kind === "local") {
    if (script.protocol === "tspl") return localError(await sendRawLocal(target.printer, script.bytes));
    return localError(await sendZplLocal(target.printer, script.payload));
  }
  return networkResult(await sendViaNetwork(target.host, target.port, script.payload));
}