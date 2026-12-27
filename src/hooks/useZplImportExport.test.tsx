// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, renderHook, cleanup } from "@testing-library/react";
import { useZplImportExport } from "./useZplImportExport";
import { useLabelStore } from "../store/labelStore";
import { printLabel } from "../lib/printSheet";
import { saveLabelImage } from "../lib/saveLabelImage";
import { fallbackTranslations as en } from "../locales";
import type { Page } from "@lwlabel/core/types/Group";

vi.mock("../lib/labelImage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  renderLabelImageUrl: vi.fn(async () => "blob:capture"),
}));
vi.mock("../lib/printSheet", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  printLabel: vi.fn(async () => undefined),
}));
vi.mock("../lib/saveLabelImage", () => ({ saveLabelImage: vi.fn(async () => true) }));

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

  it("hands the shared print quantity to system printing", async () => {
    useLabelStore.setState({ label: { widthMm: 70, heightMm: 40, dpmm: 8, printQuantity: 4 } });
    const { result } = renderHook(() => useZplImportExport({ current: null }));
    await act(async () => {
      await result.current.handlePrint();
    });
    expect(printLabel).toHaveBeenCalledWith("blob:capture", { widthMm: 70, heightMm: 40 }, 4);
  });

  const tierDataset = (rows: string[][], activeRowIndex = 0) => ({
    headers: ["tier"],
    rows,
    activeRowIndex,
    source: { kind: "csv" as const, filename: "t.csv", importedAt: "", encoding: "utf-8" as const, delimiter: ",", rowCount: rows.length },
  });

  it("exports the current page as PNG when its condition holds for the active data row", async () => {
    const pages: Page[] = [
      { objects: [] },
      { objects: [], printCondition: { match: "all", rules: [{ id: "r1", variableId: "v1", op: "equals", value: "VIP" }] } },
    ];
    useLabelStore.setState({
      pages,
      variables: [{ id: "v1", name: "tier", fnNumber: 1, defaultValue: "A" } as never],
      dataset: tierDataset([["VIP"]]) as never,
      columnMapping: { bindings: { v1: "tier" }, headerSnapshot: ["tier"] } as never,
      currentPageIndex: 1,
      userError: null,
    });
    const captureLabel = vi.fn(async () => new Blob());
    const { result } = renderHook(() => useZplImportExport({ current: { captureLabel } as never }));
    vi.mocked(saveLabelImage).mockClear();
    act(() => result.current.handleExportPng());
    expect(useLabelStore.getState().currentPageIndex).toBe(1);
    expect(captureLabel).toHaveBeenCalledTimes(1);
    expect(saveLabelImage).toHaveBeenCalledTimes(1);
  });

  it("switches to the first matching page before capturing PNG when the current page is skipped", async () => {
    const pages: Page[] = [
      { objects: [] },
      { objects: [], printCondition: { match: "all", rules: [{ id: "r1", variableId: "v1", op: "equals", value: "VIP" }] } },
    ];
    useLabelStore.setState({
      pages,
      variables: [{ id: "v1", name: "tier", fnNumber: 1, defaultValue: "A" } as never],
      dataset: tierDataset([["A"]]) as never,
      columnMapping: { bindings: { v1: "tier" }, headerSnapshot: ["tier"] } as never,
      currentPageIndex: 1,
      userError: null,
    });
    const captureLabel = vi.fn(async () => new Blob());
    const { result } = renderHook(() => useZplImportExport({ current: { captureLabel } as never }));
    vi.mocked(saveLabelImage).mockClear();
    await act(async () => {
      result.current.handleExportPng();
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(useLabelStore.getState().currentPageIndex).toBe(0);
    expect(captureLabel).toHaveBeenCalledTimes(1);
    expect(saveLabelImage).toHaveBeenCalledWith(expect.any(Promise), "label.png");
  });

  it("reports and captures nothing as PNG when no page prints for the active data row", () => {
    const pages: Page[] = [
      { objects: [], printCondition: { match: "all", rules: [{ id: "r1", variableId: "v1", op: "equals", value: "VIP" }] } },
    ];
    useLabelStore.setState({
      pages,
      variables: [{ id: "v1", name: "tier", fnNumber: 1, defaultValue: "A" } as never],
      dataset: tierDataset([["A"]]) as never,
      columnMapping: { bindings: { v1: "tier" }, headerSnapshot: ["tier"] } as never,
      currentPageIndex: 0,
      userError: null,
    });
    const captureLabel = vi.fn(async () => new Blob());
    const { result } = renderHook(() => useZplImportExport({ current: { captureLabel } as never }));
    vi.mocked(saveLabelImage).mockClear();
    act(() => result.current.handleExportPng());
    expect(captureLabel).not.toHaveBeenCalled();
    expect(saveLabelImage).not.toHaveBeenCalled();
    expect(useLabelStore.getState().userError?.message).toBe(en.app.pageConditionNoMatch);
  });
});
