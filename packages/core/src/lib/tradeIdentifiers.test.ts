import { describe, expect, it } from "vitest";
import { buildSscc, formatSsccHri, isValidIsbn10, normalizeIsbn13 } from "./tradeIdentifiers";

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
