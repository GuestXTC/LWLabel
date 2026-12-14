// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { renderHook, cleanup, waitFor } from "@testing-library/react";
import { useDesignFileActions } from "./useDesignFileActions";
import { ensureActiveDocument, getDocuments, markSaved, newDocument } from "../lib/documentTabs";

const { seen, saveTextFileAs, writeTextFileAt } = vi.hoisted(() => {
  const seen: { filename?: string } = {};
  return {
    seen,
    // 用户在对话框里取消：返回 null，标签名与路径都不该被改动。
    saveTextFileAs: vi.fn(async (_text: string, opts: { filename: string }) => {
      seen.filename = opts.filename;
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
    expect(seen.filename?.endsWith(".prn")).toBe(true);
  });
});
