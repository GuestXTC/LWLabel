import type { DeviceOpsProfile } from "@lwlabel/core/lib/deviceOps";

/** Per-printer consumable budgets and cost assumptions (webview profile only). */
const STORAGE_KEY = "lwlabel.deviceOps.v1";

type ProfileMap = Record<string, DeviceOpsProfile>;

const NUMERIC_KEYS = [
  "labelRollCount",
  "labelRollCost",
  "ribbonLengthM",
  "ribbonCostPerRoll",
  "ribbonMmPerLabel",
  "headLifeLabels",
  "baselineLabels",
] as const;

function readAll(): ProfileMap {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as ProfileMap;
  } catch {
    return {};
  }
}

function writeAll(all: ProfileMap): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage failure must not break the panel.
  }
}

function normalize(raw: unknown): DeviceOpsProfile {
  if (!raw || typeof raw !== "object") return {};
  const src = raw as Record<string, unknown>;
  const out: DeviceOpsProfile = {};
  for (const key of NUMERIC_KEYS) {
    const n = Number(src[key]);
    if (src[key] !== undefined && src[key] !== "" && Number.isFinite(n) && n >= 0) out[key] = n;
  }
  if (typeof src.currency === "string" && src.currency.trim()) out.currency = src.currency.trim().slice(0, 8);
  return out;
}

export function loadDeviceOpsProfile(key: string): DeviceOpsProfile {
  return normalize(readAll()[key]);
}

export function saveDeviceOpsProfile(key: string, profile: DeviceOpsProfile): void {
  const all = readAll();
  const clean = normalize(profile);
  if (Object.keys(clean).length === 0) {
    const { [key]: _removed, ...rest } = all;
    writeAll(rest);
    return;
  }
  writeAll({ ...all, [key]: clean });
}