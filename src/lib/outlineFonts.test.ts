import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadFontBytesSync } from "@lwlabel/core/lib/fontCache";
import { parseTtf, textToOutlinePath, type FontParseError } from "@lwlabel/core/lib/glyphOutline";
import { loadOutlineFonts } from "./outlineFonts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fontsDir = path.join(root, "src/assets/fonts");
const resourcesDir = path.join(root, "src-tauri/resources/fonts");
const FONT_FILES: Record<string, string> = {
  "PrintLabZPL-Bold.ttf": path.join(fontsDir, "PrintLabZPL-Bold.ttf"),
  "PrintLabMono.ttf": path.join(fontsDir, "PrintLabMono.ttf"),
  "VeraMono-Bold.ttf": path.join(fontsDir, "VeraMono-Bold.ttf"),
  "OCRA.ttf": path.join(fontsDir, "OCRA.ttf"),
  "OCRB.ttf": path.join(fontsDir, "OCRB.ttf"),
  "NotoSansSC-Medium.ttf": path.join(resourcesDir, "NotoSansSC-Medium.ttf"),
};
const bytesOf = (file: string) => new Uint8Array(readFileSync(FONT_FILES[file] as string));
const printLabNumGlyphs = parseTtf(bytesOf("PrintLabZPL-Bold.ttf")).numGlyphs;
const notoNumGlyphs = parseTtf(bytesOf("NotoSansSC-Medium.ttf")).numGlyphs;

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL) => {
      const href = String(url);
      const file = Object.keys(FONT_FILES).find((name) => href.includes(name));
      if (!file) return new Response(null, { status: 404 });
      return new Response(bytesOf(file));
    }),
  );
});

afterEach(() => {
  localStorage.clear();
});

describe("loadOutlineFonts", () => {
  it("uses the built-in face plus the bundled CJK fallback by default", async () => {
    const [primary, fallback] = await loadOutlineFonts({}, { customFonts: [] });
    expect(primary?.numGlyphs).toBe(printLabNumGlyphs);
    expect(fallback?.numGlyphs).toBe(notoNumGlyphs);
    const res = textToOutlinePath(primary!, "中文AB", 30, { fallbackFonts: fallback ? [fallback] : [] });
    expect(res.glyphCount).toBe(4);
    expect(res.missingGlyphs).toBe(0);
  });

  it("outlines with the selected system/bundled Chinese font from the font cache", async () => {
    loadFontBytesSync(bytesOf("NotoSansSC-Medium.ttf"), "NotoSansSC-Medium.ttf");
    const [primary] = await loadOutlineFonts(
      { printerFontName: "NotoSansSC-Medium.ttf" },
      { customFonts: [] },
    );
    expect(primary?.numGlyphs).toBe(notoNumGlyphs);
    const res = textToOutlinePath(primary!, "中文标签", 30);
    expect(res.glyphCount).toBe(4);
    expect(res.missingGlyphs).toBe(0);
  });

  it("resolves an uploaded custom-font alias to its cached bytes", async () => {
    loadFontBytesSync(bytesOf("PrintLabMono.ttf"), "E:CUSTOM.TTF");
    const [primary, fallback] = await loadOutlineFonts(
      { fontId: "I" },
      { customFonts: [{ alias: "I", path: "E:CUSTOM.TTF" }] },
    );
    expect(primary?.numGlyphs).toBe(parseTtf(bytesOf("PrintLabMono.ttf")).numGlyphs);
    expect(fallback?.numGlyphs).toBe(notoNumGlyphs);
  });

  it("falls back to the built-in face when the referenced local font has no bytes", async () => {
    const [primary, fallback] = await loadOutlineFonts(
      { printerFontName: "not-installed-anywhere.ttf" },
      { customFonts: [] },
    );
    expect(primary?.numGlyphs).toBe(printLabNumGlyphs);
    expect(fallback?.numGlyphs).toBe(notoNumGlyphs);
  });

  it("reports CFF/OpenType-PS faces instead of dropping their text", async () => {
    const otto = new Uint8Array(12);
    otto.set([0x4f, 0x54, 0x54, 0x4f], 0); // 'OTTO'
    loadFontBytesSync(otto, "E:CFF.OTF");
    await expect(
      loadOutlineFonts({ fontId: "J" }, { customFonts: [{ alias: "J", path: "E:CFF.OTF" }] }),
    ).rejects.toMatchObject({ message: "cff-outlines-unsupported" } satisfies Partial<FontParseError>);
  });
});