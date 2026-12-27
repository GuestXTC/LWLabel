import { describe, expect, it } from "vitest";
import { gs1CheckDigit, isValidGtin14, normalizeGtin14 } from "./gtin";

describe("gtin / ITF-14", () => {
  it("computes GS1 mod-10 check digits", () => {
    // GTIN-13 body 690123456789 -> check digit 2.
    expect(gs1CheckDigit("690123456789")).toBe(2);
    expect(gs1CheckDigit("123456789012")).toBe(8);
  });

  it("normalizes padded GTIN inputs to 14 digits", () => {
    expect(normalizeGtin14("6901234567892")).toBe("06901234567892");
    expect(normalizeGtin14("0 69 01234 56789 2")).toBe("06901234567892");
    expect(normalizeGtin14("12345678")).toBe("00000012345670");
  });

  it("recomputes a wrong trailing check digit and rejects garbage", () => {
    expect(normalizeGtin14("06901234567899")).toBe("06901234567892");
    expect(isValidGtin14("06901234567892")).toBe(true);
    expect(isValidGtin14("06901234567899")).toBe(false);
    expect(normalizeGtin14("abc")).toBeNull();
  });
});