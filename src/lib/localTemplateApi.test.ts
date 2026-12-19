import { describe, expect, it } from "vitest";
import {
  localTemplateRelativePath,
  normalizeTemplateFolder,
  parseLocalTemplateFiles,
  parseLocalTemplateMeta,
  sanitizeTemplateSegment,
  validateLocalTemplatePath,
} from "./localTemplateApi";

describe("local template paths", () => {
  it("sanitizes Windows-hostile names and keeps Chinese text", () => {
    expect(sanitizeTemplateSegment(" 箱贴:2026/春?  ")).toBe("箱贴_2026_春_");
    expect(sanitizeTemplateSegment("name. ")).toBe("name");
    expect(sanitizeTemplateSegment("CON")).toBe("_CON");
    expect(sanitizeTemplateSegment("..")).toBe("");
  });

  it("normalizes folder input to clean relative segments", () => {
    expect(normalizeTemplateFolder("/")).toBe("");
    expect(normalizeTemplateFolder("\\箱贴\\ 春 季/../旧/")).toBe("箱贴/春 季/旧");
    expect(normalizeTemplateFolder("a//b/./c")).toBe("a/b/c");
  });

  it("builds a .lw path for new templates", () => {
    expect(localTemplateRelativePath(" 箱贴 ", "/箱贴")).toBe("箱贴/箱贴.lw");
    expect(localTemplateRelativePath("已存在.LW", "")).toBe("已存在.lw");
    expect(localTemplateRelativePath("bad/name", "sub")).toBe("sub/bad_name.lw");
    expect(localTemplateRelativePath("   ", "/")).toBeNull();
    expect(localTemplateRelativePath("...", "/")).toBeNull();
  });

  it("validates relative template paths before IO", () => {
    expect(validateLocalTemplatePath("one.lw")).toEqual(["one.lw"]);
    expect(validateLocalTemplatePath("box/two.json")).toEqual(["box", "two.json"]);
    expect(() => validateLocalTemplatePath("../one.lw")).toThrow();
    expect(() => validateLocalTemplatePath("box/../one.lw")).toThrow();
    expect(() => validateLocalTemplatePath("/one.lw")).toThrow();
    expect(() => validateLocalTemplatePath("box\\one.lw")).toThrow();
    expect(() => validateLocalTemplatePath("C:one.lw")).toThrow();
    expect(() => validateLocalTemplatePath("notes.txt")).toThrow();
    expect(() => validateLocalTemplatePath("")).toThrow();
  });
});

describe("local template metadata", () => {
  it("reads label size and resolution from a design file", () => {
    const text = JSON.stringify({ label: { widthMm: 100, heightMm: 150, dpmm: 12 }, pages: [] });
    expect(parseLocalTemplateMeta("箱贴/外箱.lw", text, 1700000000000)).toMatchObject({
      path: "箱贴/外箱.lw",
      name: "外箱",
      fileName: "外箱.lw",
      folder: "/箱贴",
      widthMm: 100,
      heightMm: 150,
      dpi: 305,
      modifiedMs: 1700000000000,
    });
  });

  it("keeps broken JSON listable without dimensions", () => {
    expect(parseLocalTemplateMeta("bad.json", "{not json")).toMatchObject({
      name: "bad",
      folder: "/",
      widthMm: null,
      heightMm: null,
      dpi: null,
    });
    expect(parseLocalTemplateMeta("bom.lw", '\uFEFF{"label":{"widthMm":50,"heightMm":30,"dpmm":8}}')).toMatchObject({
      widthMm: 50,
      heightMm: 30,
      dpi: 203,
    });
  });

  it("filters invalid entries and sorts by folder then name", () => {
    const rows = parseLocalTemplateFiles([
      { path: "b.lw", text: "{}" },
      { path: "sub/a.lw", text: "{}" },
      { path: "a.lw", text: "{}", modifiedMs: 5 },
      { path: "../escape.lw", text: "{}" },
      { path: "notes.txt", text: "{}" },
    ]);
    expect(rows.map((row) => row.path)).toEqual(["a.lw", "b.lw", "sub/a.lw"]);
    expect(rows[0]?.modifiedMs).toBe(5);
  });
});