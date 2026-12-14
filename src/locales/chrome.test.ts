import { describe, expect, it } from "vitest";
import { LOCALE_CODES } from ".";
import {
  CHROME_LOCALES,
  chromeLocaleOptions,
  chromeStringsFor,
  isChromeLocale,
  type ChromeStrings,
} from "./chrome";

describe("chrome strings", () => {
  it("every offered language fills every key with a non-empty string", () => {
    const en = chromeStringsFor("en");
    const keys = Object.keys(en) as (keyof ChromeStrings)[];
    for (const locale of CHROME_LOCALES) {
      const dict = chromeStringsFor(locale);
      for (const key of keys) {
        expect(dict[key], `${locale}.${key}`).toBeTypeOf("string");
        expect(dict[key].trim(), `${locale}.${key}`).not.toBe("");
      }
    }
  });

  it("keeps the {n}/{version} placeholders of the English anchor", () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    const en = chromeStringsFor("en");
    for (const locale of CHROME_LOCALES) {
      const dict = chromeStringsFor(locale);
      for (const key of Object.keys(en) as (keyof ChromeStrings)[]) {
        expect(placeholders(dict[key]), `${locale}.${key}`).toEqual(placeholders(en[key]));
      }
    }
  });

  it("falls back to English for a language the chrome does not ship", () => {
    expect(isChromeLocale("de-DE")).toBe(false);
    expect(chromeStringsFor("de-DE")).toBe(chromeStringsFor("en"));
  });

  it("offers every language that has a panel dictionary", () => {
    const offered = chromeLocaleOptions().map((o) => o.value);
    expect(offered).toEqual([...CHROME_LOCALES]);
    expect(offered).toContain("zh-hans");
    expect(offered).toContain("en");
    expect([...offered].sort()).toEqual([...LOCALE_CODES].sort());
  });
});
