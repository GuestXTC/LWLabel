import { describe, expect, it } from "vitest";
import { buildSscc, formatMacAddress, formatSsccHri, isValidIsbn10, normalizeGtin14, normalizeIsbn13, setGtinIndicator } from "./tradeIdentifiers";

describe("trade identifiers", () => {
  it("converts valid ISBN-10 to ISBN-13", () => {
    expect(isValidIsbn10("0-306-40615-2")).toBe(true);
    expect(normalizeIsbn13("0-306-40615-2")).toBe("9780306406157");
    expect(normalizeIsbn13("978-0-306-40615-7")).toBe("9780306406157");
  });

  it("rejects invalid ISBN check digits", () => {
    expect(normalizeIsbn13("0-306-40615-3")).toBeNull();
    expect(normalizeIsbn13("9780306406158")).toBeNull();
    expect(normalizeIsbn13("12345")).toBeNull();
  });

  it("builds SSCC-18 with extension digit and check digit", () => {
    const sscc = buildSscc("123456789012345", "3");
    expect(sscc).toBe("301234567890123453");
    expect(sscc).toHaveLength(18);
    expect(formatSsccHri(sscc!)).toBe(`(00)${sscc}`);
    expect(buildSscc("12345678901234567", "0")).toBeNull();
    expect(buildSscc("", "0")).toBeNull();
  });

  it("pads short company prefix + serial to 16 reference digits", () => {
    expect(buildSscc("12345", "0")).toBe("000000000000123457");
  });
});

describe("GTIN and MAC helpers (#157/#158/#171)", () => {
  it("pads valid UPC-A and EAN-13 to GTIN-14 and rejects bad check digits", () => {
    expect(normalizeGtin14("036000291452")).toBe("00036000291452");
    expect(normalizeGtin14("4006381333931")).toBe("04006381333931");
    expect(normalizeGtin14("036000291453")).toBeNull();
    expect(normalizeGtin14("12345")).toBeNull();
  });

  it("changes the packaging indicator and recalculates the check digit", () => {
    const changed = setGtinIndicator("036000291452", "1");
    expect(changed).toMatch(/^1\d{13}$/);
    expect(normalizeGtin14(changed!)).toBe(changed);
    expect(setGtinIndicator("036000291452", "")).toBeNull();
  });

  it("formats MAC addresses with colons, hyphens or plain uppercase", () => {
    expect(formatMacAddress("aa-bb-cc-dd-ee-ff", "colon")).toBe("AA:BB:CC:DD:EE:FF");
    expect(formatMacAddress("aabbccddeeff", "plain")).toBe("AABBCCDDEEFF");
    expect(formatMacAddress("AA:BB:CC:DD:EE:FF", "hyphen")).toBe("AA-BB-CC-DD-EE-FF");
    expect(formatMacAddress("not-a-mac")).toBeNull();
  });
});
