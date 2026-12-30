import { describe, expect, it } from "vitest";
import { serializeDesign } from "./designFile";
import { btxmlToDesignJson, designJsonToBtxml } from "./btxml";

describe("BTXML subset interchange", () => {
  it("round-trips a design through BTXML", () => {
    const json = serializeDesign({ widthMm: 100, heightMm: 60, dpmm: 8 }, [{ objects: [] }]);
    const xml = designJsonToBtxml(json);
    expect(xml).toContain('<LWLabelDocument Schema="lwlabel-xml-1" Version="1.0" Generator="LWLabel"');
    expect(xml).not.toContain('BarTenderDocument');
    expect(xml).toContain('Width="100"');
    expect(xml).toContain('<Payload Encoding="base64">');
    const imported = btxmlToDesignJson(xml);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const parsed = JSON.parse(imported.json) as { label: { widthMm: number } };
      expect(parsed.label.widthMm).toBe(100);
    }
  });

  it("rejects non-LWLabel XML and documents without payload, while still reading legacy exports", () => {
    expect(btxmlToDesignJson("<html></html>")).toEqual({ ok: false, error: "not_btxml" });
    expect(btxmlToDesignJson("<BarTenderDocument Version=\"1.0\"><Format /></BarTenderDocument>")).toEqual({
      ok: false,
      error: "missing_payload",
    });
    const json = serializeDesign({ widthMm: 50, heightMm: 30, dpmm: 8 }, [{ objects: [] }]);
    const legacy = `<?xml version="1.0"?><BarTenderDocument Version="1.0"><Payload Encoding="base64">${btoa(unescape(encodeURIComponent(json)))}</Payload></BarTenderDocument>`;
    expect(btxmlToDesignJson(legacy).ok).toBe(true);
  });
});