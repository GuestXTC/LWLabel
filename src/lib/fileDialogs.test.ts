import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  saveTextFile,
  saveTextFileAs,
  writeTextFileAt,
  dirname,
  pickFileText,
  pickFilesText,
  pickFilesBytes,
  CSV_FILTER,
  acceptAttr,
  ZPL_SAVE_FILTERS,
  ZPL_FILTER,
  DESIGN_OPEN_FILTER,
  DESIGN_SAVE_FILTERS,
} from "./fileDialogs";

vi.mock("./platform", () => ({ isDesktopShell: true }));
const { save, open, writeFile, readTextFile, readFile, invoke } = vi.hoisted(() => ({
  save: vi.fn(),
  open: vi.fn(),
  writeFile: vi.fn(),
  readTextFile: vi.fn(),
  readFile: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save, open }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeFile, readTextFile, readFile }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

beforeEach(() => {
  save.mockReset();
  open.mockReset();
  writeFile.mockReset();
  readTextFile.mockReset();
  readFile.mockReset();
  invoke.mockReset();
});

describe("saveTextFile on the desktop", () => {
  it("hands every filter to the native dialog and writes the picked path unchanged", async () => {
    // The fs scope only allows the picked path itself, so no extension may be added.
    save.mockResolvedValue("C:\\out\\job");
    expect(await saveTextFile("^XA^XZ", { filename: "label.zpl", filters: ZPL_SAVE_FILTERS })).toBe(true);
    expect(save).toHaveBeenCalledWith({
      defaultPath: "label.zpl",
      filters: [{ name: "ZPL", extensions: ["zpl"] }, { name: "PRN", extensions: ["prn"] }],
    });
    expect(writeFile).toHaveBeenCalledWith("C:\\out\\job", new TextEncoder().encode("^XA^XZ"));
  });

  it("reports a cancelled dialog as nothing written", async () => {
    save.mockResolvedValue(null);
    expect(await saveTextFile("x", { filename: "label.zpl", filters: [ZPL_FILTER] })).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("starts the save dialog in the given directory", async () => {
    save.mockResolvedValue("D:\\工作\\label.lw");
    expect(await saveTextFile("{}", { filename: "label.lw", directory: "D:\\工作", filters: DESIGN_SAVE_FILTERS })).toBe(true);
    expect(save).toHaveBeenCalledWith({
      defaultPath: "D:\\工作\\label.lw",
      filters: [
        { name: "LWLabel 设计文件 (.lw)", extensions: ["lw"] },
        { name: "PRN", extensions: ["prn"] },
        { name: "旧版 XTC 标签 (.xtc)", extensions: ["xtc"] },
      ],
    });
  });
});

describe("writeTextFileAt on the desktop", () => {
  it("overwrites a remembered design path through the Rust command without opening a dialog", async () => {
    invoke.mockResolvedValue(undefined);
    await writeTextFileAt("D:\\工作\\标签.lw", "{}");
    expect(invoke).toHaveBeenCalledWith("write_design_file", { path: "D:\\工作\\标签.lw", content: "{}" });
    expect(save).not.toHaveBeenCalled();
    expect(writeFile).not.toHaveBeenCalled();
  });
});

describe("directory helpers", () => {
  it("reads the directory of Windows, POSIX and bare paths", () => {
    expect(dirname("D:\\工作\\标签.lw")).toBe("D:\\工作");
    expect(dirname("C:\\标签.lw")).toBe("C:\\");
    expect(dirname("/home/me/labels/a.lw")).toBe("/home/me/labels");
    expect(dirname("/a.lw")).toBe("/");
    expect(dirname("标签.lw")).toBeUndefined();
  });

  it("suggests the file name inside the opened file's directory for Save As", async () => {
    save.mockResolvedValue("D:\\工作\\标签.lw");
    expect(
      await saveTextFileAs("{}", { filename: "标签.lw", directory: "D:\\工作", filters: DESIGN_SAVE_FILTERS }),
    ).toBe("D:\\工作\\标签.lw");
    expect(save).toHaveBeenCalledWith({
      defaultPath: "D:\\工作\\标签.lw",
      filters: [
        { name: "LWLabel 设计文件 (.lw)", extensions: ["lw"] },
        { name: "PRN", extensions: ["prn"] },
        { name: "旧版 XTC 标签 (.xtc)", extensions: ["xtc"] },
      ],
    });
    expect(writeFile).toHaveBeenCalledWith("D:\\工作\\标签.lw", new TextEncoder().encode("{}"));
  });

  it("joins a directory with or without a trailing separator", async () => {
    save.mockResolvedValue("/tmp/标签.lw");
    await saveTextFileAs("{}", { filename: "标签.lw", directory: "/tmp/", filters: DESIGN_SAVE_FILTERS });
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: "/tmp/标签.lw" }));
    await saveTextFileAs("{}", { filename: "标签.lw", directory: "/tmp", filters: DESIGN_SAVE_FILTERS });
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: "/tmp/标签.lw" }));
  });
});

describe("pickFileText on the desktop", () => {
  it("keeps the picked path so opened files can be saved back in place", async () => {
    open.mockResolvedValue("C:\\in\\旧工程.xtc");
    readTextFile.mockResolvedValue('{"width":100,"height":60,"elements":[]}');
    const picked = await pickFileText(DESIGN_OPEN_FILTER);
    expect(picked).toEqual({
      name: "旧工程.xtc",
      path: "C:\\in\\旧工程.xtc",
      text: '{"width":100,"height":60,"elements":[]}',
    });
  });
});

describe("pickFilesText on the desktop", () => {
  it("enables multi-select and reads every picked file in order", async () => {
    open.mockResolvedValue(["C:\\in\\一.lw", "C:\\in\\二.ddl", "C:\\in\\三.xtc"]);
    readTextFile.mockImplementation(async (path: string) => `content:${path}`);
    const picked = await pickFilesText(DESIGN_OPEN_FILTER);
    expect(open).toHaveBeenCalledWith({
      multiple: true,
      directory: false,
      filters: [{ name: "LWLabel 设计文件 / 外部模板", extensions: ["lw", "prn", "zpl", "json", "ddl", "xtc", "epl", "btxml", "xml", "btw", "nlbl"] }],
    });
    expect(picked).toEqual([
      { name: "一.lw", path: "C:\\in\\一.lw", text: "content:C:\\in\\一.lw" },
      { name: "二.ddl", path: "C:\\in\\二.ddl", text: "content:C:\\in\\二.ddl" },
      { name: "三.xtc", path: "C:\\in\\三.xtc", text: "content:C:\\in\\三.xtc" },
    ]);
  });

  it("returns null on cancel and keeps readable files when one fails to read", async () => {
    open.mockResolvedValue(null);
    expect(await pickFilesText(DESIGN_OPEN_FILTER)).toBeNull();

    open.mockResolvedValue(["C:\\in\\好.lw", "C:\\in\\坏.lw"]);
    readTextFile.mockImplementation(async (path: string) => {
      if (path.endsWith("坏.lw")) throw new Error("EACCES");
      return '{"pages":[]}';
    });
    expect(await pickFilesText(DESIGN_OPEN_FILTER)).toEqual([
      { name: "好.lw", path: "C:\\in\\好.lw", text: '{"pages":[]}' },
    ]);
  });
});

describe("pickFilesBytes on the desktop", () => {
  it("multi-selects CSV/TSV/TXT and reads raw bytes in order", async () => {
    open.mockResolvedValue(["C:\\in\\a.csv", "C:\\in\\b.tsv"]);
    readFile.mockImplementation(async (path: string) => new TextEncoder().encode(`bytes:${path}`));
    const picked = await pickFilesBytes(CSV_FILTER);
    expect(open).toHaveBeenCalledWith({
      multiple: true,
      directory: false,
      filters: [{ name: "CSV / Text", extensions: ["csv", "tsv", "txt"] }],
    });
    expect(picked?.map((f) => f.name)).toEqual(["a.csv", "b.tsv"]);
    expect(new TextDecoder().decode(picked?.[1]?.bytes)).toBe("bytes:C:\\in\\b.tsv");
  });

  it("returns null on cancel and keeps readable files when one fails", async () => {
    open.mockResolvedValue(null);
    expect(await pickFilesBytes(CSV_FILTER)).toBeNull();

    open.mockResolvedValue(["C:\\in\\好.csv", "C:\\in\\坏.csv"]);
    readFile.mockImplementation(async (path: string) => {
      if (path.endsWith("坏.csv")) throw new Error("EACCES");
      return new Uint8Array([65]);
    });
    const picked = await pickFilesBytes(CSV_FILTER);
    expect(picked?.map((f) => f.name)).toEqual(["好.csv"]);
  });
});

describe("acceptAttr", () => {
  it("lists the extensions and each mime type once", () => {
    expect(acceptAttr(DESIGN_OPEN_FILTER)).toBe(".lw,.prn,.zpl,.json,.ddl,.xtc,.epl,.btxml,.xml,.btw,.nlbl,application/x-lwlabel");
    expect(acceptAttr(...ZPL_SAVE_FILTERS)).toBe(".zpl,.prn,text/plain");
  });
});

describe("design save filters", () => {
  it("offers .lw first, .prn as the same-content alternative, then .xtc", async () => {
    save.mockResolvedValue("C:\\out\\label.lw");
    expect(await saveTextFile("{}", { filename: "label.lw", filters: DESIGN_SAVE_FILTERS })).toBe(true);
    expect(save).toHaveBeenCalledWith({
      defaultPath: "label.lw",
      filters: [
        { name: "LWLabel 设计文件 (.lw)", extensions: ["lw"] },
        { name: "PRN", extensions: ["prn"] },
        { name: "旧版 XTC 标签 (.xtc)", extensions: ["xtc"] },
      ],
    });
  });
});
