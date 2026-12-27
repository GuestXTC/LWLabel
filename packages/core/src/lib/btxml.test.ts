import { describe, expect, it } from "vitest";
import { serializeDesign } from "./designFile";
import { btxmlToDesignJson, designJsonToBtxml } from "./btxml";

describe("BTXML subset interchange", () => {
  it("round-trips a design through BTXML", () => {
    const json = serializeDesign({ widthMm: 100, heightMm: 60, dpmm: 8 }, [{ objects: [] }]);
    const xml = designJsonToBtxml(json);
    expect(xml).toContain('<BarTenderDocument Version="1.0" Generator="LWLabel"');
    expect(xml).toContain('Width="100"');
    expect(xml).toContain('<Payload Encoding="base64">');
    const imported = btxmlToDesignJson(xml);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const parsed = JSON.parse(imported.json) as { label: { widthMm: number } };
      expect(parsed.label.widthMm).toBe(100);
    }
  });

  it("rejects non-BTXML and foreign documents without payload", () => {
    expect(btxmlToDesignJson("<html></html>")).toEqual({ ok: false, error: "not_btxml" });
    expect(btxmlToDesignJson("<BarTenderDocument Version=\"1.0\"><Format /></BarTenderDocument>")).toEqual({
      ok: false,
      error: "missing_payload",
    });
  });
});