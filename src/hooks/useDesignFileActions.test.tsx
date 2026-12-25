// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { renderHook, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { useDesignFileActions } from "./useDesignFileActions";
import { activeDocument, ensureActiveDocument, getDocuments, markSaved, newDocument, openDocument, renameActive } from "../lib/documentTabs";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../store/labelStore";
import { DEFAULT_PRINT_TARGET } from "../lib/printTarget";

function validDesignJson(): string {
  const s = useLabelStore.getState();
  return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef, s.printForm);
}

const { seen, saveTextFileAs, writeTextFileAt, pickFilesText, pickViaMenu } = vi.hoisted(() => {
  const seen: { filename?: string; directory?: string; text?: string; path?: string | null } = {};
  return {
    seen,
    pickFilesText: vi.fn(),
    pickViaMenu: vi.fn((_inputRef: unknown, pick: () => Promise<unknown>, onPicked: (value: unknown) => void) => {
      void pick().then((value) => {
        if (value) onPicked(value);
      });
    }),
    // 默认用户在对话框里取消：返回 null，标签名与路径都不该被改动。
    saveTextFileAs: vi.fn(async (text: string | ((path: string) => string), opts: { filename: string; directory?: string }) => {
      seen.filename = opts.filename;
      seen.directory = opts.directory;
      seen.text = typeof text === "function" ? text(seen.path ?? "C:\\out\\label.lw") : text;
      return seen.path ?? null;
    }),
    writeTextFileAt: vi.fn(async () => {
      // 原位覆盖由第二个用例覆盖，这里只为 mock 提供可调用的实现。
    }),
  };
});

vi.mock("../lib/fileDialogs", () => ({
  saveTextFileAs,
  writeTextFileAt,
  basename: (p: string) => p.split(/[\\/]/).pop() ?? p,
  dirname: (p: string) => p.split(/[\\/]/).slice(0, -1).join(p.includes("\\") ? "\\" : "/") || undefined,
  pickFilesText,
  pickViaMenu,
  saveErrorMessage: "Could not save the file.",
  DESIGN_OPEN_FILTER: { name: "open", extensions: ["zpl"], mimeType: "application/x-lwlabel" },
  DESIGN_SAVE_FILTERS: [{ name: "save", extensions: ["zpl"], mimeType: "application/x-lwlabel" }],
}));

afterEach(cleanup);

beforeEach(() => {
  saveTextFileAs.mockClear();
  writeTextFileAt.mockClear();
  pickFilesText.mockReset();
  pickViaMenu.mockClear();
  seen.filename = undefined;
  seen.directory = undefined;
  seen.text = undefined;
  seen.path = null;
  useLabelStore.setState({ printTarget: DEFAULT_PRINT_TARGET });
  ensureActiveDocument();
  markSaved();
});

describe("useDesignFileActions", () => {
  // 新建不再直接清空当前设计，而是由标签栏先归档当前文档再开一个空白标签。
  it("hands the New menu item to the document tabs", () => {
    const { result } = renderHook(() => useDesignFileActions());
    expect(result.current.handleNew).toBe(newDocument);
  });

  // 保存对话框的默认文件名必须沿用当前标签，而不是写死的 label.zpl。
  it("suggests the active tab name when the document has never been saved", async () => {
    const { result } = renderHook(() => useDesignFileActions());
    const active = getDocuments().tabs.find((t) => t.id === getDocuments().activeId);
    result.current.handleSave();
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalled());
    expect(seen.filename).toBe(active?.name);
    expect(seen.filename?.endsWith(".lw")).toBe(true);
  });

  it("writes the selected printer into the saved .lw", async () => {
    const target = { ...DEFAULT_PRINT_TARGET, transport: "local" as const, localPrinter: "Zebra ZD230", localChannel: "raw" as const };
    useLabelStore.setState({ printTarget: target });
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleSave();
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalled());
    const saved = JSON.parse(seen.text ?? "{}") as { printer?: unknown };
    expect(saved.printer).toEqual(target);
  });

  it("omits the printer field when no printer is bound", async () => {
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleSave();
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalled());
    expect("printer" in (JSON.parse(seen.text ?? "{}") as object)).toBe(false);
  });

  it("Save As writes a copy without retargeting the active tab", async () => {
    renameActive("Original.lw", "C:\\out\\Original.lw");
    markSaved();
    seen.path = "C:\\out\\Copy.lw";
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleSaveAs();
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalled());
    expect(seen.filename).toBe("Original.lw");
    expect(seen.directory).toBe("C:\\out");
    expect((JSON.parse(seen.text ?? "{}") as { schemaVersion?: number }).schemaVersion).toBeTypeOf("number");
    expect(activeDocument()?.name).toBe("Original.lw");
    expect(activeDocument()?.path).toBe("C:\\out\\Original.lw");
  });

  it("starts Save in the source folder when the opened format is not overwritten in place", async () => {
    openDocument("旧工程.ddl", () => undefined, "<ddl/>", undefined, "D:\\来源");
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleSave();
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalled());
    expect(seen.filename).toBe("旧工程.lw");
    expect(seen.directory).toBe("D:\\来源");
  });

  it("overwrites an opened .lw in place without opening the save dialog", async () => {
    const design = validDesignJson();
    openDocument("已有.lw", () => undefined, design, "C:\\in\\已有.lw", "C:\\in");
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleSave();
    await waitFor(() => expect(writeTextFileAt).toHaveBeenCalledWith("C:\\in\\已有.lw", expect.any(String)));
    expect(saveTextFileAs).not.toHaveBeenCalled();
  });

  const DESIGN_JSON = validDesignJson();

it("opens every file selected in the multi-select dialog as its own tab", async () => {
    openDocument("已有.lw", () => undefined, DESIGN_JSON);
    const before = getDocuments().tabs.length;
    pickFilesText.mockResolvedValue([
      { name: "甲.lw", path: "C:\\in\\甲.lw", text: DESIGN_JSON },
      { name: "乙.lw", path: "C:\\in\\乙.lw", text: DESIGN_JSON },
    ]);
    const { result } = renderHook(() => useDesignFileActions());
    result.current.handleOpen();
    await waitFor(() => expect(pickFilesText).toHaveBeenCalledWith(expect.objectContaining({ name: "open" })));
    await waitFor(() => expect(getDocuments().tabs.length).toBe(before + 2));
    const tabs = getDocuments().tabs;
    expect(tabs.slice(-2).map((t) => t.name)).toEqual(["甲.lw", "乙.lw"]);
    expect(tabs[tabs.length - 1]?.path).toBe("C:\\in\\乙.lw");
  });

  it("binds Ctrl+Shift+S to Save As and Ctrl+S to Save", async () => {
    const { result } = renderHook(() => useDesignFileActions());
    fireEvent.keyDown(window, { code: "KeyS", key: "s", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(saveTextFileAs).toHaveBeenCalledTimes(1));
    renameActive("Saved.lw", "C:\\out\\Saved.lw");
    markSaved();
    fireEvent.keyDown(window, { code: "KeyS", key: "s", ctrlKey: true });
    await waitFor(() => expect(writeTextFileAt).toHaveBeenCalledWith("C:\\out\\Saved.lw", expect.any(String)));
    expect(result.current.handleSaveAs).toBeTypeOf("function");
  });
});
