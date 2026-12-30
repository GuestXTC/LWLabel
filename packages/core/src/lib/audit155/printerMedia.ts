import type { LabelConfig } from "../../types/LabelConfig";
import { mmToDots } from "../coordinates";

export interface PrinterHardwareProfile {
  id: string;
  label: string;
  commandSet: "zpl" | "tspl";
  nativeSpeedIps: readonly number[];
  speedRangeIps: readonly [number, number];
  nativeDarknessRange: readonly [number, number];
  supportsRibbonTension: boolean;
  supportsCutter: boolean;
  supportsPeeler: boolean;
  supportsRewind: boolean;
  supportsRibbonSave: boolean;
  supportsEnergyStar: boolean;
  maxPrintWidthMm: number;
  notes: string;
}

export const PRINTER_HARDWARE_PROFILES: readonly PrinterHardwareProfile[] = [
  { id: "qr-588", label: "启锐 QR-588 / QR-588G (TSPL)", commandSet: "tspl", nativeSpeedIps: [2, 3, 4, 5, 6], speedRangeIps: [1, 6], nativeDarknessRange: [0, 15], supportsRibbonTension: false, supportsCutter: false, supportsPeeler: true, supportsRewind: false, supportsRibbonSave: true, supportsEnergyStar: false, maxPrintWidthMm: 104, notes: "桌面 4 英寸热敏机，TSPL 指令，SPEED 1–6 ips" },
  { id: "tsc-tte", label: "TSC TTP-244 Pro / TE244 (TSPL)", commandSet: "tspl", nativeSpeedIps: [2, 3, 4, 5], speedRangeIps: [1, 6], nativeDarknessRange: [0, 15], supportsRibbonTension: false, supportsCutter: true, supportsPeeler: true, supportsRewind: false, supportsRibbonSave: true, supportsEnergyStar: false, maxPrintWidthMm: 108, notes: "TSC 入门级热转印桌面机" },
  { id: "tsc-mx", label: "TSC MX241P / MX341P (TSPL)", commandSet: "tspl", nativeSpeedIps: [2, 3, 4, 6, 8, 10, 12, 14, 18], speedRangeIps: [1, 18], nativeDarknessRange: [0, 15], supportsRibbonTension: true, supportsCutter: true, supportsPeeler: true, supportsRewind: true, supportsRibbonSave: true, supportsEnergyStar: false, maxPrintWidthMm: 105, notes: "工业机支持 2–18 ips（203dpi）与碳带张力调节" },
  { id: "zebra-zd230", label: "Zebra ZD230 / ZD220 (ZPL)", commandSet: "zpl", nativeSpeedIps: [2, 3, 4, 5, 6], speedRangeIps: [2, 6], nativeDarknessRange: [0, 30], supportsRibbonTension: false, supportsCutter: false, supportsPeeler: false, supportsRewind: false, supportsRibbonSave: true, supportsEnergyStar: true, maxPrintWidthMm: 104, notes: "入门桌面机不支持 ribbon.tension 张力档位" },
  { id: "zebra-zd621", label: "Zebra ZD621 / ZD621R (ZPL)", commandSet: "zpl", nativeSpeedIps: [2, 3, 4, 6, 8, 10, 12], speedRangeIps: [2, 12], nativeDarknessRange: [0, 30], supportsRibbonTension: true, supportsCutter: true, supportsPeeler: true, supportsRewind: true, supportsRibbonSave: true, supportsEnergyStar: true, maxPrintWidthMm: 108, notes: "中高端桌面机，支持全硬件特性" },
  { id: "zebra-zt411", label: "Zebra ZT411 / ZT421 工业机 (ZPL)", commandSet: "zpl", nativeSpeedIps: [2, 3, 4, 6, 8, 10, 12, 14, 15], speedRangeIps: [2, 15], nativeDarknessRange: [0, 30], supportsRibbonTension: true, supportsCutter: true, supportsPeeler: true, supportsRewind: true, supportsRibbonSave: true, supportsEnergyStar: true, maxPrintWidthMm: 108, notes: "工业条码机，支持 15 ips 与完整介质物理控制" },
];

/** Fuzzy lookup by model string; falls back to generic ZPL/TSPL profile. */
export function resolvePrinterHardwareProfile(modelOrDriver: string): PrinterHardwareProfile {
  const m = modelOrDriver.toLowerCase();
  for (const p of PRINTER_HARDWARE_PROFILES) {
    const key = p.id.replace(/-/g, " ");
    if (m.includes(p.id) || m.includes(key) || p.label.toLowerCase().split(/[ /]/).some((tok) => tok.length >= 4 && m.includes(tok))) return p;
  }
  if (/qr|tsc|ttp|te244|g500|peel/i.test(m) || /tspl|qr-|tsc/.test(m)) {
    return { id: "tspl-generic", label: "通用 TSPL 打印机", commandSet: "tspl", nativeSpeedIps: [2, 3, 4, 5, 6], speedRangeIps: [1, 8], nativeDarknessRange: [0, 15], supportsRibbonTension: false, supportsCutter: true, supportsPeeler: true, supportsRewind: false, supportsRibbonSave: true, supportsEnergyStar: false, maxPrintWidthMm: 108, notes: "按通用 TSPL 指令集透传速度与剥离/切刀" };
  }
  return { id: "zpl-generic", label: "通用 ZPL 打印机", commandSet: "zpl", nativeSpeedIps: [2, 3, 4, 6, 8, 10, 12], speedRangeIps: [2, 14], nativeDarknessRange: [0, 30], supportsRibbonTension: true, supportsCutter: true, supportsPeeler: true, supportsRewind: true, supportsRibbonSave: true, supportsEnergyStar: true, maxPrintWidthMm: 112, notes: "按通用 ZPL/SGD 指令集透传" };
}

export function nativeSpeedOptionsIps(profile: PrinterHardwareProfile, densityDpmm = 8): number[] {
  const maxIps = densityDpmm >= 12 ? Math.min(profile.speedRangeIps[1], 6) : profile.speedRangeIps[1];
  return profile.nativeSpeedIps.filter((v) => v <= maxIps);
}

/** SGD immediate setvar lines that must be sent BEFORE ^XA (outside format blocks). */
export function buildZplMediaSgdLines(label: LabelConfig): string[] {
  const out: string[] = [];
  const setvar = (k: string, v: string) => out.push(`! U1 setvar "${k}" "${v}"`);
  if (label.sensorThreshold !== undefined) setvar("sensor.gap.thold", String(label.sensorThreshold));
  if (label.sensorGain !== undefined) setvar("sensor.gap.brightness", String(label.sensorGain));
  if (label.rewindTorque) setvar("ribbon.tension", label.rewindTorque);
  if (label.ribbonSaveEnabled && !label.rewindTorque) setvar("ribbon.tension", "low");
  if (label.headSleepMinutes !== undefined) {
    setvar("power.energy_star.enable", label.headSleepMinutes > 0 ? "on" : "off");
    if (label.headSleepMinutes > 0) setvar("power.energy_star.timeout", String(label.headSleepMinutes));
  }
  return out;
}

/** Pre-^XA immediate commands for ribbon-save backfeed. */
export function buildZplRibbonSaveImmediateLines(label: LabelConfig): string[] {
  if (label.ribbonSaveEnabled && !label.backfeedSequence) return ["~JSB"];
  return [];
}

/** Inside-^XA media rest position commands (~TA and ^MM rewind if requested). */
export function buildZplMediaPositionLines(label: LabelConfig): string[] {
  const out: string[] = [];
  if (label.peelOffsetMm !== undefined) {
    out.push(`~TA${Math.round(label.peelOffsetMm * label.dpmm)}`);
  } else if (label.tearOffsetDots !== undefined) {
    out.push(`~TA${Math.round(label.tearOffsetDots)}`);
  } else if (label.ribbonSaveEnabled && (label.ribbonSaveRetractMm ?? 0) > 0) {
    out.push(`~TA-${mmToDots(label.ribbonSaveRetractMm ?? 0, label.dpmm)}`);
  }
  return out;
}

/** Compute effective per-object darkness for heatOffset, clamped to ZPL 0..30. */
export function effectiveObjectDarkness(baseDarkness: number | undefined, heatOffset: number | undefined): number | null {
  if (heatOffset === undefined || heatOffset === 0) return null;
  return Math.min(30, Math.max(0, Math.round((baseDarkness ?? 16) + heatOffset)));
}

export interface TsplMediaDerived {
  speedIps?: number;
  peel?: boolean;
  cutter?: "off" | "batch" | "label";
  offsetMm?: number;
}

export function deriveTsplMediaOptions(label: LabelConfig): TsplMediaDerived {
  const cutter = label.mediaMode === "C" || label.mediaMode === "D" ? "label" : label.mediaMode === "K" ? "batch" : "off";
  return {
    speedIps: label.printSpeed,
    peel: label.mediaMode === "P" || label.mediaMode === "V" || Boolean(label.mediaModePrepeel),
    cutter,
    offsetMm: label.peelOffsetMm !== undefined ? Math.round(label.peelOffsetMm * 100) / 100 : label.tearOffsetDots !== undefined ? Math.round((label.tearOffsetDots / label.dpmm) * 100) / 100 : undefined,
  };
}
