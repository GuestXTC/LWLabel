import { describe, expect, it } from "vitest";
import { gtin14WithCheck, mod10CheckDigit } from "./gs1";
import {
  formatGs1Hri,
  gs1Compliance,
  gs1DateDaysUntil,
  udiCompliance,
} from "./gs1Compliance";

const gtin = gtin14WithCheck("690123456789");
const ssccBody = "30614141123456789";
const sscc = ssccBody + mod10CheckDigit(ssccBody);

describe("GS1 / UDI compliance", () => {
  it("accepts a complete UDI payload and formats HRI", () => {
    const content = `01${gtin}1727060110LOT001\u001d21SER0001`;
    const result = udiCompliance(content, { today: new Date(2026, 11, 19) });
    expect(result.ok).toBe(true);
    expect(result.isUdi).toBe(true);
    expect(result.hri).toBe(`(01)${gtin}(17)270601(10)LOT001(21)SER0001`);
    expect(result.issues).toEqual([]);
  });

  it("reports missing DI and production identifiers when UDI is required", () => {
    const missingDi = udiCompliance(`(17)270201(10)LOT`, { today: new Date(2026, 11, 19) });
    expect(missingDi.ok).toBe(false);
    expect(missingDi.issues.map((i) => i.code)).toContain("udiMissingDi");

    const missingPi = udiCompliance(`(01)${gtin}`, { today: new Date(2026, 11, 19) });
    expect(missingPi.ok).toBe(false);
    expect(missingPi.issues.map((i) => i.code)).toContain("udiMissingPi");
    expect(missingPi.isUdi).toBe(false);
  });

  it("checks GTIN and SSCC check digits and reports invalid fields", () => {
    const badGtin = `${gtin.slice(0, -1)}${gtin.endsWith("0") ? "1" : "0"}`;
    const result = gs1Compliance(`(01)${badGtin}(17)270201(10)LOT`);
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.code === "invalidValue" && i.ai === "01")).toBe(true);

    const validSscc = gs1Compliance(`(00)${sscc}`);
    expect(validSscc.ok).toBe(true);
    expect(validSscc.issues).toEqual([]);
    const badSscc = `${sscc.slice(0, -1)}${sscc.endsWith("0") ? "1" : "0"}`;
    expect(gs1Compliance(`(00)${badSscc}`).issues.some((i) => i.code === "invalidValue" && i.ai === "00")).toBe(true);
  });

  it("warns on expired and expiring-soon dates and handles end-of-month dates", () => {
    const today = new Date(2026, 11, 19);
    expect(gs1DateDaysUntil("270200", today)).toBe(71);
    expect(gs1DateDaysUntil("261319", today)).toBeNull();

    const expiring = gs1Compliance(`(01)${gtin}(17)261231(10)LOT`, { today });
    expect(expiring.ok).toBe(true);
    expect(expiring.issues.map((i) => i.code)).toContain("expiringSoon");

    const expired = gs1Compliance(`(01)${gtin}(17)250101(10)LOT`, { today });
    expect(expired.issues.map((i) => i.code)).toContain("expired");

    // Production / packaging dates are past dates by definition, never an expiry.
    const produced = gs1Compliance(`(01)${gtin}(11)260101(13)260102(17)270601(10)LOT`, { today });
    expect(produced.issues.filter((i) => i.code === "expired" || i.code === "expiringSoon")).toEqual([]);
    const bestBefore = gs1Compliance(`(01)${gtin}(15)250101(10)LOT`, { today });
    expect(bestBefore.issues.map((i) => i.code)).toContain("expired");
    expect(formatGs1Hri("not-gs1")).toBeNull();
  });
});


