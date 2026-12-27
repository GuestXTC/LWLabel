import { describe, it, expect } from "vitest";
import {
  decodeRfidTagHex,
  encodeRfidTagData,
  gs1KeyWithCheck,
  gs1KeyOf,
  isValidGs1Key,
  rfidSerialOf,
  type RfidTagData,
} from "./rfidTagData";

describe("GS1 EPC Tag Data Standard encoders", () => {
  it("validates GS1 check digits", () => {
    expect(gs1KeyWithCheck("1061414100734")).toMatch(/^\d{14}$/);
    expect(isValidGs1Key(gs1KeyWithCheck("1061414100734"))).toBe(true);
    expect(isValidGs1Key("10614141007340")).toBe(false);
  });

  it("encodes SGTIN-96 per the TDS partition table and round-trips", () => {
    const gtin = gs1KeyWithCheck("1061414100734");
    const data: RfidTagData = {
      scheme: "sgtin-96",
      filter: 7,
      companyPrefix: "0614141",
      gtin,
      serial: "2",
    };
    const encoded = encodeRfidTagData(data);
    expect(encoded.bits).toBe(96);
    expect(encoded.hex).toHaveLength(24);
    // Header 30, filter 7 + partition 5, CP 0614141, item 100734, serial 2.
    expect(encoded.hex).toBe("30F4257BF4625F8000000002");
    expect(encoded.pureUri).toBe("urn:epc:id:sgtin:0614141.100734.2");
    expect(encoded.tagUri).toBe("urn:epc:tag:sgtin-96:7.0614141.100734.2");
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.scheme).toBe("sgtin-96");
    expect(decoded.data.companyPrefix).toBe("0614141");
    expect(decoded.data.itemReference).toBe("100734");
    expect(decoded.data.serial).toBe("2");
    expect(gs1KeyOf(decoded.data)).toBe(gtin);
    expect(rfidSerialOf(decoded.data)).toBe("2");
  });

  
  it("encodes SSCC-96 with 24 zero reserved bits", () => {
    const sscc = gs1KeyWithCheck("00614141123456789");
    const encoded = encodeRfidTagData({
      scheme: "sscc-96",
      filter: 6,
      companyPrefix: "0614141",
      sscc,
    });
    expect(encoded.hex).toHaveLength(24);
    expect(encoded.hex.startsWith("31D4")).toBe(true);
    expect(encoded.hex.endsWith("000000")).toBe(true); // 24 reserved zero bits
    expect(encoded.pureUri).toBe("urn:epc:id:sscc:0614141.0123456789");
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.data.serialReference).toBe("0123456789");
    expect(decoded.data.extensionDigit).toBe("0");
    expect(gs1KeyOf(decoded.data)).toBe(sscc);
  });

  it("encodes SGLN-96 with location and 41-bit extension", () => {
    const gln = gs1KeyWithCheck("061414112345");
    const encoded = encodeRfidTagData({
      scheme: "sgln-96",
      filter: 0,
      companyPrefix: "0614141",
      gln,
      extension: "400",
    });
    expect(encoded.pureUri).toBe("urn:epc:id:sgln:0614141.12345.400");
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.data.locationReference).toBe("12345");
    expect(decoded.data.extension).toBe("400");
    expect(gs1KeyOf(decoded.data)).toBe(gln);
  });

  it("encodes GRAI-96 with CP + asset type and 38-bit serial", () => {
    const encoded = encodeRfidTagData({
      scheme: "grai-96",
      filter: 0,
      companyPrefix: "0614141",
      grai: "061414112345",
      serial: "1234",
    });
    expect(encoded.pureUri).toBe("urn:epc:id:grai:0614141.12345.1234");
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.data.assetType).toBe("12345");
    expect(decoded.data.serial).toBe("1234");
    expect(gs1KeyOf(decoded.data)).toBe(gs1KeyWithCheck("061414112345"));
  });

  it("encodes GIAI-96 with 42-62 bit numeric asset reference", () => {
    const encoded = encodeRfidTagData({
      scheme: "giai-96",
      filter: 0,
      companyPrefix: "0614141",
      giai: "0614141123456",
    });
    expect(encoded.pureUri).toBe("urn:epc:id:giai:0614141.123456");
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.data.assetReference).toBe("123456");
    expect(gs1KeyOf(decoded.data)).toBe("0614141123456");
    expect(rfidSerialOf(decoded.data)).toBe("123456");
  });

  it("supports legacy SGTIN-64 with an explicit company prefix index", () => {
    const encoded = encodeRfidTagData({
      scheme: "sgtin-64",
      filter: 2,
      companyPrefixIndex: 14501,
      itemReferenceValue: 765432,
      serial: "123456",
    });
    expect(encoded.bits).toBe(64);
    expect(encoded.hex).toHaveLength(16);
    const decoded = decodeRfidTagHex(encoded.hex);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.scheme).toBe("sgtin-64");
    expect(decoded.data.companyPrefixIndex).toBe(14501);
    expect(decoded.data.itemReferenceValue).toBe(765432);
    expect(decoded.data.serial).toBe("123456");
    expect(() =>
      encodeRfidTagData({ scheme: "sgtin-64", filter: 0, itemReferenceValue: 1, serial: "1" }),
    ).toThrow(/companyPrefixIndex/);
  });

  it("rejects invalid check digits, mismatched prefixes, leading-zero serials and overflow", () => {
    expect(() =>
      encodeRfidTagData({
        scheme: "sgtin-96",
        filter: 0,
        companyPrefix: "0614141",
        gtin: "10614141007340",
        serial: "1",
      }),
    ).toThrow(/check digit/i);
    expect(() =>
      encodeRfidTagData({
        scheme: "sgtin-96",
        filter: 0,
        companyPrefix: "0614142",
        gtin: gs1KeyWithCheck("1061414100734"),
        serial: "1",
      }),
    ).toThrow(/company prefix/i);
    expect(() =>
      encodeRfidTagData({
        scheme: "sgtin-96",
        filter: 0,
        companyPrefix: "0614141",
        gtin: gs1KeyWithCheck("1061414100734"),
        serial: "01",
      }),
    ).toThrow(/leading zeros/i);
    expect(() =>
      encodeRfidTagData({
        scheme: "sgtin-96",
        filter: 0,
        companyPrefix: "0614141",
        gtin: gs1KeyWithCheck("1061414100734"),
        serial: (2n ** 38n).toString(),
      }),
    ).toThrow(/38-bit/);
    expect(() =>
      encodeRfidTagData({ scheme: "sgln-96", filter: 0, companyPrefix: "0614141", gln: gs1KeyWithCheck("061414112345"), extension: (2n ** 41n).toString() }),
    ).toThrow(/41-bit/);
    expect(decodeRfidTagHex("00").ok).toBe(false);
    expect(decodeRfidTagHex("FF".repeat(12)).ok).toBe(false);
  });

  it("validates SSCC check digits and supports all partition widths", () => {
    for (const cp of ["0614141", "06141411", "061414112"]) {
      const body = `0${cp}${"1".repeat(16 - cp.length)}`;
      const encoded = encodeRfidTagData({ scheme: "sscc-96", filter: 0, companyPrefix: cp, sscc: gs1KeyWithCheck(body) });
      expect(decodeRfidTagHex(encoded.hex).ok).toBe(true);
    }
    expect(() =>
      encodeRfidTagData({ scheme: "sscc-96", filter: 0, companyPrefix: "0614141", sscc: "006141411234567891" }),
    ).toThrow(/check digit/i);
  });
});