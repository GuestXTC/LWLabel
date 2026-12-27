// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GS1_AI_SPECS, resetGs1AiOverlay } from "@lwlabel/core/lib/gs1";
import { GS1_AI_UPDATE_FORMAT } from "@lwlabel/core/lib/gs1CatalogUpdate";
import {
  activateGs1CatalogOverlay,
  applyStoredGs1CatalogOverlay,
  clearGs1CatalogOverlay,
  exportGs1CatalogUpdateTemplate,
  getGs1CatalogOverlayState,
  GS1_AI_OVERLAY_STORAGE_KEY,
} from "./gs1CatalogOverlay";
import { AI_BY_GROUP, rebuildGs1Palette } from "./gs1BuilderPalette";

const UPDATE = {
  format: GS1_AI_UPDATE_FORMAT,
  version: "2026.12",
  updatedAt: "2026-12-27T00:00:00.000Z",
  source: "unit test",
  entries: [{ ai: "975", kind: "varNum", len: 6, group: "internal", title: "Test internal code" }],
};

beforeEach(() => {
  localStorage.clear();
  resetGs1AiOverlay();
  rebuildGs1Palette();
});

afterEach(() => {
  localStorage.clear();
  resetGs1AiOverlay();
  rebuildGs1Palette();
});

describe("gs1CatalogOverlay", () => {
  it("persists, activates and exposes overlay entries in the palette", () => {
    expect(getGs1CatalogOverlayState().active).toBe(false);
    const result = activateGs1CatalogOverlay(JSON.stringify(UPDATE));
    expect(result.ok).toBe(true);
    expect(result.state).toMatchObject({ active: true, version: "2026.12", entries: 1, source: "unit test" });
    expect(localStorage.getItem(GS1_AI_OVERLAY_STORAGE_KEY)).toContain("Test internal code");
    expect(GS1_AI_SPECS.some((s) => s.ai === "975" && s.title === "Test internal code")).toBe(true);
    expect(AI_BY_GROUP.internal.some((s) => s.ai === "975")).toBe(true);
  });

  it("rejects invalid updates atomically without touching the active catalog", () => {
    const invalid = { ...UPDATE, entries: [{ ai: "9", kind: "varNum", len: 6, group: "internal", title: "bad" }] };
    const result = activateGs1CatalogOverlay(JSON.stringify(invalid));
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(localStorage.getItem(GS1_AI_OVERLAY_STORAGE_KEY)).toBeNull();
    expect(result.state.active).toBe(false);
    expect(GS1_AI_SPECS.some((s) => s.ai === "975")).toBe(false);
  });

  it("re-applies a stored overlay on boot and clears it cleanly", () => {
    localStorage.setItem(GS1_AI_OVERLAY_STORAGE_KEY, JSON.stringify(UPDATE));
    applyStoredGs1CatalogOverlay();
    expect(GS1_AI_SPECS.some((s) => s.ai === "975")).toBe(true);
    expect(AI_BY_GROUP.internal.some((s) => s.ai === "975")).toBe(true);
    const cleared = clearGs1CatalogOverlay();
    expect(cleared.active).toBe(false);
    expect(localStorage.getItem(GS1_AI_OVERLAY_STORAGE_KEY)).toBeNull();
    expect(GS1_AI_SPECS.some((s) => s.ai === "975")).toBe(false);
    expect(AI_BY_GROUP.internal.some((s) => s.ai === "975")).toBe(false);
  });

  it("ignores corrupt stored data and ships a valid update template", () => {
    localStorage.setItem(GS1_AI_OVERLAY_STORAGE_KEY, "{not json");
    applyStoredGs1CatalogOverlay();
    expect(getGs1CatalogOverlayState().active).toBe(false);
    const template = exportGs1CatalogUpdateTemplate();
    expect(activateGs1CatalogOverlay(template).ok).toBe(true);
  });
});