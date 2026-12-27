import { describe, expect, it } from "vitest";
import bwipjs from "bwip-js/node";
import {
  buildChinaDrugTrace,
  buildEuFmd,
  buildGs1Composite,
  buildHibcLic,
  buildHibcPas,
  buildPti,
  dpmPresetProps,
  hibcCheckCharacter,
  parseHibc,
  verifyHibcCheck,
} from "./gs1Industry";
import {
  formatGs1JulianDate,
  formatGs1TwoDigitDate,
  resolveGs1DateValue,
  resolveGs1JulianDate,
  resolveGs1TwoDigitYear,
} from "./gs1DateWindow";
import { gs1Compliance } from "./gs1Compliance";
import {
  GS1_AI_UPDATE_FORMAT,
  gs1CatalogFingerprint,
  parseGs1AiCatalogUpdate,
} from "./gs1CatalogUpdate";
import { GS1_AI_SPECS, aiSpec, registerGs1AiOverlay, resetGs1AiOverlay, validateGs1Segment } from "./gs1";

describe("GS1 two-digit year window", () => {
  it("resolves two-digit years inside the 49-past / 50-future GS1 window", () => {
    const now = new Date(2026, 11, 27);
    expect(resolveGs1TwoDigitYear("00", {}, now)).toBe(2000);
    expect(resolveGs1TwoDigitYear("49", {}, now)).toBe(2049);
    expect(resolveGs1TwoDigitYear("50", {}, now)).toBe(2050);
    expect(resolveGs1TwoDigitYear("76", {}, now)).toBe(2076);
    expect(resolveGs1TwoDigitYear("77", {}, now)).toBe(1977);
    expect(resolveGs1TwoDigitYear("99", {}, now)).toBe(1999);
    expect(resolveGs1TwoDigitYear("ab", {}, now)).toBeNull();
  });

  it("honours custom windows and date formats", () => {
    const now = new Date(2026, 0, 1);
    expect(resolveGs1TwoDigitYear("99", { referenceYear: 2026, pastYears: 10, futureYears: 10 }, now)).toBeNull();
    expect(resolveGs1TwoDigitYear("20", { referenceYear: 2026, pastYears: 10, futureYears: 10 }, now)).toBe(2020);
    expect(resolveGs1DateValue("270200", { referenceYear: 2026 }, now)).toEqual({ year: 2027, month: 2, day: 0 });
    expect(resolveGs1DateValue("20270215", {}, now)).toEqual({ year: 2027, month: 2, day: 15 });
    expect(resolveGs1DateValue("270229", { referenceYear: 2026 }, now)).toBeNull();
    const leap = formatGs1JulianDate(new Date(2024, 11, 31));
    expect(leap).toBe("24366");
    expect(formatGs1JulianDate(new Date(2026, 0, 1))).toBe("26001");
    expect(resolveGs1JulianDate("24366", {}, now)?.toISOString().slice(0, 10)).toBe("2024-12-31");
    expect(resolveGs1JulianDate("25366", {}, now)).toBeNull();
    expect(formatGs1TwoDigitDate(new Date(2027, 11, 31))).toBe("271231");
  });

  it("uses the configured window in compliance expiry checks", () => {
    const today = new Date(2026, 11, 19);
    const defaultWindow = gs1Compliance("(01)09501101530003(17)700101(10)LOT", { today });
    expect(defaultWindow.issues.some((i) => i.code === "expired")).toBe(false);
    const legacyWindow = gs1Compliance("(01)09501101530003(17)700101(10)LOT", {
      today,
      twoDigitYearWindow: { referenceYear: 2026, pastYears: 95, futureYears: 5 },
    });
    expect(legacyWindow.issues.some((i) => i.code === "expired")).toBe(true);
  });
});

describe("HIBC LIC / PAS", () => {
  it("reproduces ANSI/HIBC reference check characters", () => {
    expect(hibcCheckCharacter("+A99912345/$$52001510X3")).toBe("3");
    expect(hibcCheckCharacter("+/EU9C83416F/Z34H159")).toBe("$");
    expect(hibcCheckCharacter("+A123BJC5D6E7")).toBe("F");
    expect(hibcCheckCharacter("+bad\u00e9")).toBeNull();
  });

  it("builds HIBC LIC primary + secondary and verifies the check character", () => {
    const result = buildHibcLic({ lic: "A999", pcn: "1234", uom: "5", expiry: "20015", expiryFormat: "YYJJJ", lot: "10X3" });
    expect(result.ok).toBe(true);
    expect(result.payload).toBe("+A99912345/$$52001510X33");
    expect(verifyHibcCheck(result.payload ?? "")).toBe(true);
    expect(parseHibc(result.payload ?? "")).toMatchObject({ valid: true, kind: "lic", check: "3" });

    const primaryOnly = buildHibcLic({ lic: "A123", pcn: "BJC5D6E7", uom: "1" });
    expect(primaryOnly.ok).toBe(true);
    expect(primaryOnly.payload).toBe("+A123BJC5D6E71G");
    expect(verifyHibcCheck(primaryOnly.payload ?? "")).toBe(true);
    expect(primaryOnly.warnings.length).toBe(1);

    const lotOnly = buildHibcLic({ lic: "J123", pcn: "12345", uom: "1", lot: "ABC123" });
    expect(lotOnly.payload?.startsWith("+J123123451/$$7ABC123")).toBe(true);
    expect(verifyHibcCheck(lotOnly.payload ?? "")).toBe(true);

    expect(buildHibcLic({ lic: "1123", pcn: "X", uom: "1" }).ok).toBe(false);
    expect(buildHibcLic({ lic: "A123", pcn: "X", uom: "1", expiry: "2701" }).ok).toBe(false);
    expect(buildHibcLic({ lic: "A123", pcn: "X", uom: "1", expiry: "270115" }).ok).toBe(false);
    expect(buildHibcLic({ lic: "A123", pcn: "X", uom: "1", expiry: "270115", lot: "L1" }).ok).toBe(true);
  });

  it("builds HIBC PAS combined structures", () => {
    const result = buildHibcPas({
      where: "E",
      fields: [
        { what: "U9C", data: "83416F" },
        { what: "Z", data: "34H159" },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.payload).toBe("+/EU9C83416F/Z34H159$");
    expect(verifyHibcCheck(result.payload ?? "")).toBe(true);
    expect(parseHibc(result.payload ?? "")).toMatchObject({ valid: true, kind: "pas", parts: ["+", "EU9C83416F", "Z34H159"] });
    expect(buildHibcPas({ where: "", fields: [] }).ok).toBe(false);
    expect(buildHibcPas({ where: "E", fields: [{ what: "A", data: "bad\u00e9" }] }).ok).toBe(false);
  });
});

describe("industry GS1 profiles", () => {
  it("builds EU FMD DataMatrix content with 01/21/10/17", () => {
    const result = buildEuFmd({ gtin: "09501101530003", serial: "SN123456", batch: "LOT9", expiry: "271231" });
    expect(result.ok).toBe(true);
    expect(result.hri).toBe("(01)09501101530003(21)SN123456(10)LOT9(17)271231");
    expect(result.payload).toBe("010950110153000321SN123456\u001d10LOT9\u001d17271231");
    expect(buildEuFmd({ gtin: "09501101530003", serial: "", batch: "L", expiry: "271231" }).ok).toBe(false);
    expect(buildEuFmd({ gtin: "09501101530003", serial: "S", batch: "L", expiry: "271331" }).ok).toBe(false);
  });

  it("builds PTI labels and validates quantities", () => {
    const result = buildPti({ gtin: "09501101530003", lot: "LOT1", quantity: "24" });
    expect(result.ok).toBe(true);
    expect(result.hri).toBe("(01)09501101530003(10)LOT1(37)24");
    expect(result.payload).toBe("010950110153000310LOT1\u001d3724");
    expect(buildPti({ gtin: "09501101530003", lot: "LOT1", quantity: "X" }).ok).toBe(false);
    const withSerial = buildPti({ gtin: "09501101530003", lot: "LOT1", quantity: "24", serial: "SER" });
    expect(withSerial.hri).toBe("(01)09501101530003(10)LOT1(37)24(21)SER");
  });

  it("validates 20-digit China drug trace codes", () => {
    expect(buildChinaDrugTrace({ code: "81234567890123456789" }).ok).toBe(true);
    expect(buildChinaDrugTrace({ code: "8123 4567 8901 2345 6789" }).payload).toBe("81234567890123456789");
    expect(buildChinaDrugTrace({ code: "12345" }).ok).toBe(false);
  });

  it("composes GS1 Composite payloads that bwip-js renders", () => {
    const ok = buildGs1Composite({
      profile: "gs1-128",
      linear: "(01)09501101530003(21)SERIAL1",
      composite: "(10)LOT1(17)271231",
    });
    expect(ok.ok).toBe(true);
    expect(ok.bwipBcid).toBe("gs1-128composite");
    expect(ok.bwipText).toBe("(01)09501101530003(21)SERIAL1|(10)LOT1(17)271231");
    const svg = bwipjs.toSVG({ bcid: ok.bwipBcid ?? "", text: ok.bwipText ?? "", scale: 2 });
    expect(svg).toContain("<svg");
    expect(svg.length).toBeGreaterThan(500);

    const ean = buildGs1Composite({ profile: "ean13", linear: "5901234123457", composite: "(21)12345" });
    expect(ean.ok).toBe(true);
    expect(bwipjs.toSVG({ bcid: ean.bwipBcid ?? "", text: ean.bwipText ?? "" })).toContain("<svg");
    expect(buildGs1Composite({ profile: "ean13", linear: "5901234123450", composite: "(21)1" }).ok).toBe(false);
    expect(buildGs1Composite({ profile: "gs1-128", linear: "not-gs1", composite: "(21)1" }).ok).toBe(false);
    expect(buildGs1Composite({ profile: "gs1-128", linear: "(01)09501101530003", composite: "no-parens" }).ok).toBe(false);
  });

  it("derives DPM preset props at a label density", () => {
    const dm = dpmPresetProps("dm-025", 8);
    expect(dm).toMatchObject({ ok: true, carrier: "datamatrix", moduleMm: 0.254 });
    expect(dm.props).toMatchObject({ dimension: 2, quality: 200, gs1: true });
    expect(dpmPresetProps("dm-038", 12).props).toMatchObject({ dimension: 5 });
    expect(dpmPresetProps("qr-033", 8)).toMatchObject({ ok: true, carrier: "qrcode" });
    expect(dpmPresetProps("missing", 8).ok).toBe(false);
  });
});

describe("GS1 AI catalog updates", () => {
  const validUpdate = {
    format: GS1_AI_UPDATE_FORMAT,
    version: "2026.12",
    source: "test dictionary",
    entries: [
      { ai: "9999", kind: "fixedAlnum", len: 3, group: "internal", title: "TEST AI", ex: ["01"] },
      { ai: "7230", kind: "fixedAlnum", len: 2, group: "attributes", title: "CERT # 1" },
    ],
  };

  it("validates update files atomically", () => {
    expect(parseGs1AiCatalogUpdate("{broken").ok).toBe(false);
    expect(parseGs1AiCatalogUpdate({ ...validUpdate, format: "other" }).errors).toContain(`format must be "${GS1_AI_UPDATE_FORMAT}"`);
    const duplicate = { ...validUpdate, entries: [validUpdate.entries[0], validUpdate.entries[0]] };
    expect(parseGs1AiCatalogUpdate(duplicate).ok).toBe(false);
    const bad = { ...validUpdate, entries: [{ ai: "ABC", kind: "nope", len: 0, group: "x", title: "" }] };
    const badResult = parseGs1AiCatalogUpdate(bad);
    expect(badResult.ok).toBe(false);
    expect(badResult.errors.length).toBeGreaterThanOrEqual(4);
    const good = parseGs1AiCatalogUpdate(JSON.stringify(validUpdate));
    expect(good.ok).toBe(true);
    expect(good.update?.entries).toHaveLength(2);
    expect(good.fingerprint).toBe(gs1CatalogFingerprint(JSON.stringify(good.update?.entries)));
  });

  it("applies overlay entries at runtime and restores the bundled catalog", () => {
    const before = GS1_AI_SPECS.length;
    const parsed = parseGs1AiCatalogUpdate(validUpdate);
    expect(parsed.ok).toBe(true);
    registerGs1AiOverlay(parsed.update?.entries ?? []);
    expect(aiSpec("9999")?.title).toBe("TEST AI");
    expect(aiSpec("7230")).toBeDefined();
    expect(validateGs1Segment("9999", "ABC")).toBeNull();
    expect(validateGs1Segment("9999", "AB")).toBe("exactLength");
    expect(validateGs1Segment("01", "09501101530003")).toBeNull();
    resetGs1AiOverlay();
    expect(aiSpec("9999")).toBeUndefined();
    expect(aiSpec("7230")).toBeUndefined();
    expect(GS1_AI_SPECS.length).toBe(before);
  });
});