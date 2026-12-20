import { describe, expect, it } from "vitest";
import { STARTER_CATEGORIES, STARTER_TEMPLATES } from "@lwlabel/core/lib/starterTemplates";
import { starterStrings } from "./starterStrings";

describe("starterStrings", () => {
  for (const locale of ["en", "zh-hans", "zh-hant"] as const) {
    it(`has a name and description for every starter (${locale})`, () => {
      const t = starterStrings(locale);
      for (const starter of STARTER_TEMPLATES) {
        const name = t.name(starter.id);
        const description = t.description(starter.id);
        expect(name, `${starter.id} name falls back to its id`).not.toBe(starter.id);
        expect(name.trim().length, `${starter.id} name is empty`).toBeGreaterThan(0);
        expect(description.trim().length, `${starter.id} description is empty`).toBeGreaterThan(0);
      }
      for (const category of STARTER_CATEGORIES) {
        expect(t.category(category)).not.toBe("");
        expect(t.chrome.dimensions).not.toBe("");
      }
    });
  }
});