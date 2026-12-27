/**
 * Persisted runtime GS1 AI catalog overlay. A validated dictionary update is
 * stored in localStorage and re-applied on boot; the bundled catalog stays
 * untouched so "Reset" always restores a known-good state.
 */
import {
  GS1_AI_CATALOG_META,
  registerGs1AiOverlay,
  resetGs1AiOverlay,
} from "@lwlabel/core/lib/gs1";
import { gs1CatalogFingerprint, parseGs1AiCatalogUpdate, type Gs1AiCatalogUpdate } from "@lwlabel/core/lib/gs1CatalogUpdate";
import type { Gs1AiCatalogEntry } from "@lwlabel/core/lib/gs1AiCatalog.types";
import { rebuildGs1Palette } from "./gs1BuilderPalette";

export const GS1_AI_OVERLAY_STORAGE_KEY = "lwlabel.gs1.aiOverlay";

export interface Gs1CatalogOverlayState {
  active: boolean;
  version: string;
  updatedAt: string | null;
  source: string | null;
  entries: number;
  fingerprint: string;
  bundledEntries: number;
  bundledSource: string;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readStored(): Gs1AiCatalogUpdate | null {
  const store = storage();
  const raw = store?.getItem(GS1_AI_OVERLAY_STORAGE_KEY);
  if (!raw) return null;
  const parsed = parseGs1AiCatalogUpdate(raw);
  return parsed.ok && parsed.update ? parsed.update : null;
}

/** Apply the stored overlay (called once at app boot). Corrupt data is ignored. */
export function applyStoredGs1CatalogOverlay(): void {
  const update = readStored();
  if (!update) {
    resetGs1AiOverlay();
    rebuildGs1Palette();
    return;
  }
  registerGs1AiOverlay(update.entries);
  rebuildGs1Palette();
}

/** Validate, persist and activate an AI dictionary update. */
export function activateGs1CatalogOverlay(input: string): { ok: boolean; errors: string[]; notes: string[]; state: Gs1CatalogOverlayState } {
  const result = parseGs1AiCatalogUpdate(input);
  if (!result.ok || !result.update) return { ok: false, errors: result.errors, notes: result.notes, state: getGs1CatalogOverlayState() };
  storage()?.setItem(GS1_AI_OVERLAY_STORAGE_KEY, JSON.stringify(result.update));
  registerGs1AiOverlay(result.update.entries);
  rebuildGs1Palette();
  return { ok: true, errors: [], notes: result.notes, state: getGs1CatalogOverlayState() };
}

/** Remove the overlay and restore the bundled dictionary. */
export function clearGs1CatalogOverlay(): Gs1CatalogOverlayState {
  storage()?.removeItem(GS1_AI_OVERLAY_STORAGE_KEY);
  resetGs1AiOverlay();
  rebuildGs1Palette();
  return getGs1CatalogOverlayState();
}

export function getGs1CatalogOverlayState(): Gs1CatalogOverlayState {
  const update = readStored();
  return describeGs1CatalogOverlay(update);
}

export function describeGs1CatalogOverlay(update: Pick<Gs1AiCatalogUpdate, "version" | "updatedAt" | "source" | "entries"> | null): Gs1CatalogOverlayState {
  if (!update) {
    return {
      active: false,
      version: "",
      updatedAt: null,
      source: null,
      entries: 0,
      fingerprint: "",
      bundledEntries: GS1_AI_CATALOG_META.entries,
      bundledSource: GS1_AI_CATALOG_META.source,
    };
  }
  return {
    active: true,
    version: update.version,
    updatedAt: update.updatedAt ?? null,
    source: update.source ?? null,
    entries: update.entries.length,
    fingerprint: gs1CatalogFingerprint(JSON.stringify(update.entries)),
    bundledEntries: GS1_AI_CATALOG_META.entries,
    bundledSource: GS1_AI_CATALOG_META.source,
  };
}

/** Template update file for operators (round-trips through the validator). */
export function exportGs1CatalogUpdateTemplate(): string {
  const entries: Gs1AiCatalogEntry[] = [
    { ai: "01", kind: "gtin", len: 14, group: "identification", title: "GTIN" },
  ];
  return JSON.stringify(
    {
      format: "lwlabel-gs1-ai-update",
      version: new Date().toISOString().slice(0, 10),
      source: "local dictionary snapshot",
      entries,
    },
    null,
    2,
  );
}