import { describe, expect, it } from "vitest";
import { STARTER_TEMPLATES, getStarter } from "@lwlabel/core/lib/starterTemplates";
import { renderToStaticMarkup } from "react-dom/server";
import { StarterPreview } from "./StarterPreview";

describe("StarterPreview", () => {
  it("renders the actual template objects instead of an empty white frame", () => {
    const starter = getStarter("basic-barcode");
    if (!starter) throw new Error("basic-barcode starter is missing");
    const html = renderToStaticMarkup(<StarterPreview starter={starter} />);
    expect(html).toContain("<svg");
    expect(html).toContain("ABC-123456");
    expect(html).toMatch(/<rect[^>]+fill="#111827"/);
  });

  it("produces visible content for every non-empty starter", () => {
    for (const starter of STARTER_TEMPLATES) {
      const html = renderToStaticMarkup(<StarterPreview starter={starter} />);
      expect(html, `${starter.id} must render an svg`).toContain("<svg");
      expect(html, starter.id).not.toContain("NaN");
      if (starter.id !== "blank") {
        expect(html, `${starter.id} preview is blank`).toMatch(/<text|<path|<rect[^>]+fill="#111827"/);
      }
    }
  });
});