// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, renderHook, cleanup } from "@testing-library/react";
import { useZplImportExport } from "./useZplImportExport";
import { useLabelStore } from "../store/labelStore";
import { printLabel } from "../lib/printSheet";
import type { Page } from "@lwlabel/core/types/Group";

const { saveTextFile } = vi.hoisted(() => ({ saveTextFile: vi.fn(async () => true) }));
vi.mock("../lib/fileDialogs", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  saveTextFile,
}));
vi.mock("../lib/labelImage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  renderLabelImageUrl: vi.fn(async () => "blob:capture"),
}));
vi.mock("../lib/printSheet", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  printLabel: vi.fn(async () => undefined),
}));

const pages: Page[] = [
  {
    objects: [
      {
        id: "q", type: "qrcode", x: 10, y: 10, rotation: 90,
        props: { content: "https://example.test", magnification: 4, errorCorrection: "M", model: 2, rotation: "R" },
      } as never,
    ],
  },
];

beforeEach(() => {
  saveTextFile.mockClear();
  useLabelStore.setState({
    label: { widthMm: 70, heightMm: 40, dpmm: 8 },
    pages,
    variables: [],
    currentPageIndex: 0,
    selectedIds: [],
    dataset: null,
    columnMapping: null,
    previewMode: { status: "idle" },
    outputSource: "label",
    keepExportMetadata: false,
  });
});

afterEach(cleanup);

describe("direct-print ZPL and the sidecar setting", () => {
  it("hands the printer plain ZPL by default", () => {
    const { result } = renderHook(() => useZplImportExport({ current: null }));
    const zpl = result.current.currentZpl();
    expect(zpl).not.toContain("LWLabel:");
    expect(zpl).toContain("^GFA");
  });

  it("keeps the metadata once the user opted in", () => {
    useLabelStore.setState({ keepExportMetadata: true });
    const { result } = renderHook(() => useZplImportExport({ current: null }));
    expect(result.current.currentZpl()).toContain("^FXLWLabel:");
  });

  it("saves exported ZPL under .prn only, never .zpl", async () => {
    const { result } = renderHook(() => useZplImportExport({ current: null }));
    act(() => result.current.handleDownload());
    expect(saveTextFile).toHaveBeenCalledWith(expect.stringContaining("^XA"), {
      filename: "label.prn",
      filters: [{ name: "PRN", extensions: ["prn"], mimeType: "text/plain" }],
    });
  });

  it("hands the shared print quantity to system printing", async () => {
    useLabelStore.setState({ label: { widthMm: 70, heightMm: 40, dpmm: 8, printQuantity: 4 } });
    const { result } = renderHook(() => useZplImportExport({ current: null }));
    await act(async () => {
      await result.current.handlePrint();
    });
    expect(printLabel).toHaveBeenCalledWith("blob:capture", { widthMm: 70, heightMm: 40 }, 4);
  });
});
