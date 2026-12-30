import { describe, expect, it } from "vitest";
import { formatCustomCharsetSerial } from "./customBaseSerial";
import { buildGs1Composite } from "./gs1Industry";
import { buildAdvancedBarcodeBox } from "./advancedBarcodeRaster";
import { barcodeNeedsAdvancedRaster } from "./barcodeAdvanced";

describe("batch-one hardening core fixes", () => {
  it("#289 adaptiveWidth works independently of carryMode wrap, and off still wraps", () => {
    expect(formatCustomCharsetSerial("99", 5, { charset: "0123456789", carryMode: "wrap", adaptiveWidth: true })).toBe("104");
    expect(formatCustomCharsetSerial("99", 5, { charset: "0123456789", carryMode: "wrap", adaptiveWidth: false })).toBe("04");
    expect(formatCustomCharsetSerial("99", 5, { charset: "0123456789", carryMode: "expand" })).toBe("104");
    expect(formatCustomCharsetSerial("001", -2, { charset: "0123456789", adaptiveWidth: true })).toBe("999");
  });

  it("#164 DataBar composite profiles normalize GTIN and build real raster boxes for all 4 profiles", () => {
    const omniNorm = buildGs1Composite({ profile: "databar-omni", linear: "0400638133393", composite: "(10)LOT1(17)271231" });
    expect(omniNorm.ok).toBe(true);
    expect(omniNorm.bwipText).toContain("(01)04006381333931");

    const omniBadExtra = buildGs1Composite({ profile: "databar-omni", linear: "(01)09501101530003(21)SERIAL", composite: "(10)LOT1" });
    expect(omniBadExtra.ok).toBe(false);

    const cases: Array<[string, string]> = [
      ["gs1-128", "(01)09501101530003(21)SERIAL1"],
      ["ean13", "4006381333931"],
      ["databar-omni", "0400638133393"],
      ["databar-expanded", "(01)04006381333931"],
    ];
    for (const [profile, linear] of cases) {
      const box = buildAdvancedBarcodeBox({
        type: "telepen",
        content: linear,
        props: { gs1Composite: true, gs1CompositeProfile: profile, ccText: "(10)LOT1(17)271231", width: 360, height: 200 } as never,
      });
      expect(box, `composite box for ${profile}`).not.toBeNull();
      expect(box!.widthDots).toBeGreaterThan(50);
      expect(box!.raster.bytes.length).toBeGreaterThan(0);
    }
  });

  it("#164 inline linear|composite in content takes precedence over stale ccText", () => {
    const a = buildAdvancedBarcodeBox({
      type: "code128",
      content: "(01)09501101530003|(10)LOT-NEW",
      props: { gs1Composite: true, gs1CompositeProfile: "gs1-128", ccText: "(10)OLD" } as never,
    });
    const b = buildAdvancedBarcodeBox({
      type: "code128",
      content: "(01)09501101530003|(10)LOT-NEW",
      props: { gs1Composite: true, gs1CompositeProfile: "gs1-128", ccText: "(10)LOT-NEW" } as never,
    });
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(Array.from(a!.raster.bytes)).toEqual(Array.from(b!.raster.bytes));
  });

  it("#137 Aztec readerInit without explicit layers produces a full-symbol raster; Rune & Compact stay valid", () => {
    expect(barcodeNeedsAdvancedRaster("aztec", { aztecReaderInit: true })).toBe(true);
    const initBox = buildAdvancedBarcodeBox({
      type: "aztec",
      content: "https://lwlabel.cn",
      props: { aztecReaderInit: true } as never,
    });
    expect(initBox).not.toBeNull();
    expect(initBox!.symbolCols).toBeGreaterThanOrEqual(19);

    const runeBox = buildAdvancedBarcodeBox({ type: "aztec", content: "255", props: { ecLevel: 300 } as never });
    expect(runeBox).not.toBeNull();
    expect(runeBox!.symbolCols).toBe(11);
    expect(runeBox!.symbolRows).toBe(11);
    expect(buildAdvancedBarcodeBox({ type: "aztec", content: "256", props: { ecLevel: 300 } as never })).toBeNull();

    const compactWithLayers = buildAdvancedBarcodeBox({
      type: "aztec",
      content: "COMPACT",
      props: { ecLevel: 102, aztecLayers: 5 } as never,
    });
    expect(compactWithLayers).not.toBeNull();
  });
});