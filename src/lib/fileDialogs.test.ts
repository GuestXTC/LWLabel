import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  saveTextFile,
  pickFileText,
  acceptAttr,
  ZPL_SAVE_FILTERS,
  ZPL_FILTER,
  DESIGN_OPEN_FILTER,
  DESIGN_SAVE_FILTERS,
} from "./fileDialogs";

vi.mock("./platform", () => ({ isDesktopShell: true }));
const { save, open, writeFile, readTextFile } = vi.hoisted(() => ({
  save: vi.fn(),
  open: vi.fn(),
  writeFile: vi.fn(),
  readTextFile: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save, open }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeFile, readTextFile }));

beforeEach(() => {
  save.mockReset();
  open.mockReset();
  writeFile.mockReset();
  readTextFile.mockReset();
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

describe("acceptAttr", () => {
  it("lists the extensions and each mime type once", () => {
    expect(acceptAttr(DESIGN_OPEN_FILTER)).toBe(".lw,.prn,.zpl,.json,.ddl,.xtc,application/x-lwlabel");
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
