import { describe, expect, it, vi } from "vitest";
import type * as FontCache from "../fontCache";

// The label's default font only exists in the cache at runtime; stub the lookup
// so a default can stand in for a face the tests can name.
const { getFontFamily } = vi.hoisted(() => ({
  getFontFamily: vi.fn((name: string) => (name === "E:DEFAULT.TTF" ? "'zpl-default'" : undefined)),
}));
vi.mock("../fontCache", async (importOriginal) => ({
  ...(await importOriginal<typeof FontCache>()),
  getFontFamily,
}));

import { getTextRenderMetrics } from "./textRenderMetrics";
import type { LabelObject } from "../../types/Group";
import type { LabelConfig } from "../../types/LabelConfig";

const DEFAULT_FAMILY = "'PrintLab ZPL', sans-serif";

const text = (fontId?: string, fontWidth = 30): LabelObject =>
  ({
    id: "t",
    type: "text",
    x: 0,
    y: 0,
    rotation: 0,
    positionType: "FO",
    props: { content: "300mm*50", fontHeight: 30, fontWidth, rotation: "N", fontId },
  }) as unknown as LabelObject;

const label = {
  defaultFontId: "M",
  customFonts: [{ alias: "M", path: "E:DEFAULT.TTF" }],
} as Pick<LabelConfig, "customFonts" | "defaultFontId">;

describe("getTextRenderMetrics font resolution", () => {
  it("keeps a built-in ^A field on the machine face even when the label has a default TTF", () => {
    // Font 0 prints at the ZPL width ratio; a wider default TTF squeezed into
    // that ratio overlapped its own glyphs, which is the reported defect.
    const metrics = getTextRenderMetrics(text("0"), undefined, label);
    expect(metrics?.fontFamily).toBe(DEFAULT_FAMILY);
    expect(metrics?.fontStyle).toBe("bold");
  });

  it("never lets the label default font stand in for a field that names none", () => {
    // The default is an emit-time fallback only: drawing it here squeezed a
    // proportional face into the ZPL width ratio and collided its glyphs.
    const metrics = getTextRenderMetrics(text(undefined), undefined, label);
    expect(metrics?.fontFamily).toBe(DEFAULT_FAMILY);
    expect(metrics?.fontStyle).toBe("bold");
  });

  it("still resolves a field that names the custom alias itself", () => {
    const metrics = getTextRenderMetrics(text("M"), undefined, label);
    expect(metrics?.fontFamily).toBe("'zpl-default'");
  });

  it("honours a field marked bold on top of a real face", () => {
    // A real TTF would otherwise render at its own weight; the bold flag is the
    // user's override, and the measure has to take it too or the box undershoots.
    const light = getTextRenderMetrics(text("M"), undefined, label);
    const bold = getTextRenderMetrics(
      { ...(text("M") as unknown as { props: object }), props: { ...(text("M") as unknown as { props: object }).props, bold: true } } as unknown as LabelObject,
      undefined,
      label,
    );
    expect(light?.fontStyle).toBe("normal");
    expect(bold?.fontStyle).toBe("bold");
  });
});
