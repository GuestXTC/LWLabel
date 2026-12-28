/**
 * Resolves the TrueType faces behind a text object's "Convert to outlines"
 * action. The primary face is whatever the canvas draws the field with
 * (uploaded/custom alias, system/bundled font, or the built-in device face);
 * the bundled Noto Sans SC face is appended as a per-glyph fallback so Chinese
 * characters never silently vanish when the selected face is Latin-only.
 */
import { resolvePreviewFontName } from "@lwlabel/core/lib/customFonts";
import { getFontBytes } from "@lwlabel/core/lib/fontCache";
import { parseTtf, type ParsedFont } from "@lwlabel/core/lib/glyphOutline";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import printLabZplUrl from "../assets/fonts/PrintLabZPL-Bold.ttf?url";
import printLabMonoUrl from "../assets/fonts/PrintLabMono.ttf?url";
import veraMonoBoldUrl from "../assets/fonts/VeraMono-Bold.ttf?url";
import ocraUrl from "../assets/fonts/OCRA.ttf?url";
import ocrbUrl from "../assets/fonts/OCRB.ttf?url";
import notoSansScUrl from "../../src-tauri/resources/fonts/NotoSansSC-Medium.ttf?url";
import { ensureSystemFontByName } from "./systemFontPick";

const ASSET_URLS = {
  zpl: printLabZplUrl,
  mono: printLabMonoUrl,
  veraBold: veraMonoBoldUrl,
  ocra: ocraUrl,
  ocrb: ocrbUrl,
  cjk: notoSansScUrl,
} as const;

type OutlineAsset = keyof typeof ASSET_URLS;

/** Canvas substitute faces for the built-in ZPL device fonts (A–H). */
const BUILTIN_ASSET: Record<string, OutlineAsset> = {
  "0": "zpl",
  A: "mono",
  B: "veraBold",
  C: "mono",
  D: "mono",
  E: "ocrb",
  F: "mono",
  G: "mono",
  H: "ocra",
};

export interface OutlineFontProps {
  fontId?: string;
  printerFontName?: string;
}

type OutlineLabel = Pick<LabelConfig, "customFonts" | "defaultFontId">;

const parsedCache = new Map<string, Promise<ParsedFont>>();

function parseCached(key: string, loadBytes: () => Promise<Uint8Array>): Promise<ParsedFont> {
  let job = parsedCache.get(key);
  if (!job) {
    job = loadBytes()
      .then((bytes) => parseTtf(bytes))
      .catch((err) => {
        parsedCache.delete(key);
        throw err;
      });
    parsedCache.set(key, job);
  }
  return job;
}

function loadAssetFace(asset: OutlineAsset): Promise<ParsedFont> {
  const url = ASSET_URLS[asset];
  return parseCached(`asset:${asset}`, async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`font fetch ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  });
}

/** Bytes of a cached font ref. `printerFontName` may be bare (`msyh.ttc`) or
 *  carry a device prefix (`E:ARIAL.TTF`); both spellings are tried. When a
 *  desktop system font is not in the cache yet (first click right after
 *  opening a design), re-read it from the system font directory once. */
async function loadCachedFace(ref: string): Promise<ParsedFont | undefined> {
  const trimmed = ref.trim();
  if (!trimmed) return undefined;
  const bare = trimmed.includes(":") ? trimmed.slice(trimmed.indexOf(":") + 1) : trimmed;
  const read = () => getFontBytes(trimmed) ?? (bare !== trimmed ? getFontBytes(bare) : undefined);
  let bytes = read();
  if (!bytes) {
    try {
      await ensureSystemFontByName(bare);
    } catch {
      // A missing local font falls back to the built-in face below; the
      // canvas does the same, so the outlined result still has visible ink.
    }
    bytes = read();
  }
  if (!bytes) return undefined;
  return parseCached(`cache:${trimmed.toLowerCase()}`, async () => bytes);
}

/**
 * Faces for one text object, primary first. A selected font that cannot be
 * read or parsed falls back to the built-in face the canvas would show;
 * CFF/OpenType-PS faces still reject with `FontParseError` so the panel can
 * explain why instead of substituting glyphs silently.
 */
export async function loadOutlineFonts(
  props: OutlineFontProps,
  label: OutlineLabel,
): Promise<ParsedFont[]> {
  const customPath = resolvePreviewFontName(label, props.fontId);
  const primaryRef = customPath ?? props.printerFontName;
  let primary: ParsedFont | undefined;
  if (primaryRef) primary = await loadCachedFace(primaryRef);
  if (!primary) {
    const asset = (props.fontId && BUILTIN_ASSET[props.fontId]) || "zpl";
    primary = await loadAssetFace(asset);
  }
  let fallback: ParsedFont | undefined;
  try {
    fallback = await loadAssetFace("cjk");
  } catch {
    // No bundled CJK face available: the caller's missing-glyph check still
    // blocks conversion when the primary face cannot draw the text.
  }
  return fallback && fallback !== primary ? [primary, fallback] : [primary];
}