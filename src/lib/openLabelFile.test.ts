// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { classifyLabelFile, editableOpenedPath, openLabelFileText } from "./openLabelFile";
import { useLabelStore } from "../store/labelStore";

const XTC_JSON = JSON.stringify({ width: 100, height: 60, elements: [] });
const DESIGN_JSON = JSON.stringify({ schemaVersion: 1, pages: [] });

beforeEach(() => {
  useLabelStore.getState().newDesign();
  useLabelStore.getState().clearUserError();
});

describe("classifyLabelFile", () => {
  it("按内容区分设计文件与原始 ZPL", () => {
    expect(classifyLabelFile('{"version":1}')).toBe("design");
    expect(classifyLabelFile("^XA^FDx^FS^XZ")).toBe("zpl");
    expect(classifyLabelFile("hello world")).toBe("unknown");
    expect(classifyLabelFile("   ")).toBe("unknown");
  });
});

describe("editableOpenedPath", () => {
  it("remembers paths that saving can overwrite in place", () => {
    expect(editableOpenedPath("C:\\in\\label.lw", DESIGN_JSON)).toBe("C:\\in\\label.lw");
    expect(editableOpenedPath("C:\\in\\label.prn", DESIGN_JSON)).toBe("C:\\in\\label.prn");
    expect(editableOpenedPath("C:\\in\\label.xtc", XTC_JSON)).toBe("C:\\in\\label.xtc");
    expect(editableOpenedPath("C:\\in\\LABEL.XTC", XTC_JSON)).toBe("C:\\in\\LABEL.XTC");
  });

  it("does not remember read-only source formats or mismatched content", () => {
    expect(editableOpenedPath("C:\\in\\label.ddl", "<DLabel/>")).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.zpl", "^XA^XZ")).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.json", DESIGN_JSON)).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.lw", XTC_JSON)).toBeUndefined();
    expect(editableOpenedPath("C:\\in\\label.xtc", DESIGN_JSON)).toBeUndefined();
    expect(editableOpenedPath(undefined, DESIGN_JSON)).toBeUndefined();
  });
});

describe("openLabelFileText", () => {
  it("无法识别的文件仍落到原来的错误提示", () => {
    expect(openLabelFileText("hello world")).toBe("unknown");
    expect(useLabelStore.getState().userError).not.toBeNull();
  });

  it("别人给的 .zpl 指令文本也按内容识别并导入", () => {
    const zpl = "^XA^FO10,10^A0N,30,30^FDHELLO^FS^XZ";
    useLabelStore.getState().clearUserError();
    expect(classifyLabelFile(zpl)).toBe("zpl");
    expect(openLabelFileText(zpl)).toBe("zpl");
    expect(useLabelStore.getState().userError).toBeNull();
    expect(useLabelStore.getState().pages.flatMap((p) => p.objects).length).toBeGreaterThan(0);
  });

  // 纯 ZPL 不携带密度：打开它不能继承当前标签的 12 dpmm（300 dpi），
  // 否则同一份指令在不同标签页里打开的尺寸会不一样。缺省按 8 点/毫米。
  it("opens plain ZPL at the 203 dpi default, not the open tab's density", () => {
    useLabelStore.setState({ label: { widthMm: 100, heightMm: 60, dpmm: 12 } });
    openLabelFileText("^XA^PW640^LL320^FO10,10^FDX^FS^XZ");
    const label = useLabelStore.getState().label;
    expect(label.dpmm).toBe(8);
    expect(label.widthMm).toBe(80);
    expect(label.heightMm).toBe(40);
  });
});
