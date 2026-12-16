// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { renderHook, cleanup, waitFor } from "@testing-library/react";
import { useDesignFileActions } from "./useDesignFileActions";
import { ensureActiveDocument, getDocuments, markSaved, newDocument } from "../lib/documentTabs";
import { useLabelStore } from "../store/labelStore";
import { DEFAULT_PRINT_TARGET } from "../lib/printTarget";

const { seen, saveTextFileAs, writeTextFileAt } = vi.hoisted(() => {
  const seen: { filename?: string; text?: string } = {};
  return {
    seen,
    // 用户在对话框里取消：返回 null，标签名与路径都不该被改动。
    saveTextFileAs: vi.fn(async (text: string | ((path: string) => string), opts: { filename: string }) => {
      seen.filename = opts.filename;
      seen.text = typeof text === "function" ? text("C:\\out\\label.lw") : text;
      return null;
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
  pickFileText: vi.fn(),
  pickViaMenu: vi.fn(),
  saveErrorMessage: "Could not save the file.",
  DESIGN_OPEN_FILTER: { name: "open", extensions: ["zpl"], mimeType: "application/x-zplab" },
  DESIGN_SAVE_FILTERS: [{ name: "save", extensions: ["zpl"], mimeType: "application/x-zplab" }],
}));

afterEach(cleanup);

beforeEach(() => {
  saveTextFileAs.mockClear();
  writeTextFileAt.mockClear();
  seen.filename = undefined;
  seen.text = undefined;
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
});
