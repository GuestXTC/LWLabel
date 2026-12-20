import { describe, expect, it } from "vitest";
import { cjkFontDetail, cjkFontIssue, containsCjk, cjkFontSupported } from "@lwlabel/core/lib/cjkFont";
import { computePreflight } from "@lwlabel/core/lib/preflight";
import type { PageLabel } from "@lwlabel/core/types/LabelConfig";
import type { LeafObject } from "@lwlabel/core/registry";

const label = { defaultFontId: "A" };

describe("cjkFont", () => {
  it("detects Han, kana, Hangul and full-width punctuation but not ASCII", () => {
    expect(containsCjk("ABC-123")).toBe(false);
    expect(containsCjk("生产日期")).toBe(true);
    expect(containsCjk("カタカナ")).toBe(true);
    expect(containsCjk("한글")).toBe(true);
    expect(containsCjk("（合格）")).toBe(true);
  });

  it("flags built-in slots and accepts explicit or mapped custom fonts", () => {
    expect(cjkFontIssue({ content: "中文", fontId: "A" }, label)).toEqual({ font: "A", sample: "中" });
    expect(cjkFontIssue({ content: "中文" }, label)).toEqual({ font: "A", sample: "中" });
    expect(cjkFontIssue({ content: "中文", printerFontName: "E:CJK.TTF" }, label)).toBeNull();
    expect(cjkFontIssue({ content: "中文", fontId: "I" }, { ...label, customFonts: [{ alias: "I", path: "E:CJK.TTF" }] })).toBeNull();
    expect(cjkFontIssue({ content: "中文", fontId: "I" }, label)).toEqual({ font: "I", sample: "中" });
    expect(cjkFontIssue({ content: "ABC", fontId: "A" }, label)).toBeNull();
  });

  it("does not flag a direct device font name and explains the warning detail", () => {
    expect(cjkFontSupported({ printerFontName: "E:CJK.TTF" }, label)).toBe(true);
    expect(cjkFontDetail({ font: "0", sample: "中" })).toContain("^A0");
    expect(cjkFontDetail({ font: "0", sample: "中" })).toContain("中");
  });

  it("surfaces cjkFontMissing in preflight for a built-in slot and clears it for a mapped custom font", () => {
    const page: PageLabel = { widthMm: 100, heightMm: 50, dpmm: 8, defaultFontId: "A" } as PageLabel;
    const textLeaf = (props: Record<string, unknown>) =>
      ({ id: "t1", type: "text", x: 10, y: 10, rotation: 0, props: { content: "中文标签", fontHeight: 30, fontWidth: 0, rotation: "N", ...props } }) as unknown as LeafObject;
    expect(computePreflight([textLeaf({ fontId: "A" })], { label: page }, "mm").some((f) => f.kind === "cjkFontMissing")).toBe(true);
    expect(computePreflight([textLeaf({ fontId: "A" })], { label: { ...page, customFonts: [{ alias: "A", path: "E:CJK.TTF" }] } }, "mm").some((f) => f.kind === "cjkFontMissing")).toBe(false);
    expect(computePreflight([textLeaf({ printerFontName: "E:CJK.TTF" })], { label: page }, "mm").some((f) => f.kind === "cjkFontMissing")).toBe(false);
  });
});