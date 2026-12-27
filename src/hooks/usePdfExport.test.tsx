// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type * as LabelImage from "../lib/labelImage";
import type * as FileDialogs from "../lib/fileDialogs";
import type * as Writer from "@lwlabel/core/lib/pdfWriter";
import { useLabelStore } from "../store/labelStore";
import type { LabelObject, Page } from "@lwlabel/core/types/Group";

const { renderLabelMono, saveFile, writePdf } = vi.hoisted(() => ({
  renderLabelMono: vi.fn(),
  saveFile: vi.fn(async () => true),
  writePdf: vi.fn(() => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
}));
vi.mock("../lib/labelImage", async (importOriginal) => ({ ...(await importOriginal<typeof LabelImage>()), renderLabelMono }));
vi.mock("../lib/fileDialogs", async (importOriginal) => ({ ...(await importOriginal<typeof FileDialogs>()), saveFile }));
vi.mock("@lwlabel/core/lib/pdfWriter", async (importOriginal) => ({ ...(await importOriginal<typeof Writer>()), writePdf }));
vi.mock("../lib/platform", async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), isDesktopShell: true }));

import { usePdfExport } from "./usePdfExport";
import { fallbackTranslations as en } from "../locales";

const text = (id: string): LabelObject => ({ id, type: "text", x: 10, y: 10, rotation: 0, props: { content: id, fontHeight: 30, fontWidth: 0, rotation: "N" } }) as never;
const condition = (value: string) => ({
  match: "all" as const,
  rules: [{ id: "r1", variableId: "v1", op: "equals" as const, value }],
});
const dataset = (rows: string[][], activeRowIndex = 0) => ({
  headers: ["tier"],
  rows,
  activeRowIndex,
  source: { kind: "csv", filename: "t.csv", importedAt: "", encoding: "utf-8", delimiter: ",", rowCount: rows.length },
});
const mapping = { bindings: { v1: "tier" }, headerSnapshot: ["tier"] };
const variable = { id: "v1", name: "tier", fnNumber: 1, defaultValue: "A" };
interface RenderedJob { objects: { id: string }[]; active: { records: readonly (readonly string[])[] } | null }
const jobAt = (i: number) => renderLabelMono.mock.calls[i]![1] as RenderedJob;
const pdfPagesAt = (i: number) => (writePdf.mock.calls[i] as unknown as unknown[])[0];
const raster = { width: 32, height: 8, mono: new Uint8Array(32) };
// The printer renderer is paced through the async path, so a settle must outlast it.
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 300)); });

beforeEach(() => {
  renderLabelMono.mockReset();
  saveFile.mockClear();
  writePdf.mockClear();
  useLabelStore.setState({
    label: { widthMm: 4, heightMm: 1, dpmm: 8 },
    pages: [{ objects: [text("a")], jmDensity: "B" }, { objects: [text("b")] }] as Page[],
    currentPageIndex: 1,
    variables: [],
    dataset: null,
    columnMapping: null,
    previewProvider: "printer",
    userError: null,
  });
});

describe("usePdfExport", () => {
  it("renders every page through the renderer and writes one file with a page per label", async () => {
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportPdf();
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(renderLabelMono).toHaveBeenCalledTimes(2);
    expect(writePdf).toHaveBeenCalledWith(
      [expect.objectContaining({ widthMm: 4, heightMm: 1, width: 32 }), expect.objectContaining({ widthMm: 4, heightMm: 1 })],
      { producer: "LWLabel", subject: "Rendered with Connected printer" },
    );
    expect(saveFile).toHaveBeenCalledWith(expect.any(Blob), { filename: "label.pdf", filters: [expect.objectContaining({ extensions: ["pdf"] })] });
    expect(result.current.progress).toBeNull();
  });

  it("captures only the page on screen when no renderer draws the others", async () => {
    useLabelStore.setState({ previewProvider: "none" });
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportPdf();
    });
    await flush();
    expect(renderLabelMono).toHaveBeenCalledTimes(1);
    expect(renderLabelMono.mock.calls[0]![1]).toEqual(expect.objectContaining({ objects: [expect.objectContaining({ id: "b" })] }));
  });

  it("writes no file when a page fails or the export is cancelled, and reports the failed page", async () => {
    renderLabelMono.mockResolvedValueOnce(raster).mockRejectedValueOnce(new Error("Could not reach the printer."));
    useLabelStore.setState({ previewProvider: "printer" });
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportPdf();
    });
    await flush();
    expect(saveFile).not.toHaveBeenCalled();
    expect(useLabelStore.getState().userError?.message).toBe("Label 2 could not be rendered: Could not reach the printer.");

    let release: (() => void) | undefined;
    renderLabelMono.mockReset();
    renderLabelMono.mockImplementation(() => new Promise((resolve) => { release = () => resolve(raster); }));
    await act(async () => {
      result.current.exportPdf();
    });
    expect(result.current.progress).toEqual({ done: 0, total: 2, saving: false });
    act(() => result.current.cancel());
    await act(async () => {
      release?.();
    });
    await flush();
    expect(saveFile).not.toHaveBeenCalled();
    expect(result.current.progress).toBeNull();
  });

  it("exports only the pages whose condition holds for the active data record", async () => {
    const pages: Page[] = [
      { objects: [text("general")] },
      { objects: [text("vip")], printCondition: condition("VIP") },
    ];
    useLabelStore.setState({
      pages,
      variables: [variable as never],
      dataset: dataset([["VIP"], ["A"]], 1) as never,
      columnMapping: mapping as never,
      currentPageIndex: 0,
    });
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportPdf();
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(renderLabelMono).toHaveBeenCalledTimes(1);
    expect(jobAt(0).objects.map((o) => o.id)).toEqual(["general"]);
    expect(pdfPagesAt(0)).toHaveLength(1);
    expect(saveFile).toHaveBeenCalled();

    renderLabelMono.mockClear();
    writePdf.mockClear();
    saveFile.mockClear();
    useLabelStore.setState({ dataset: dataset([["VIP"], ["A"]], 0) as never });
    const second = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      second.result.current.exportPdf();
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(renderLabelMono).toHaveBeenCalledTimes(2);
    expect(Array.from({ length: 2 }, (_, i) => jobAt(i).objects[0]?.id)).toEqual(["general", "vip"]);
  });

  it("reports when every page is skipped for the current data", async () => {
    useLabelStore.setState({
      pages: [{ objects: [text("vip")], printCondition: condition("VIP") }],
      variables: [variable as never],
      dataset: dataset([["A"]]) as never,
      columnMapping: mapping as never,
    });
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportPdf();
    });
    expect(renderLabelMono).not.toHaveBeenCalled();
    expect(writePdf).not.toHaveBeenCalled();
    expect(saveFile).not.toHaveBeenCalled();
    expect(useLabelStore.getState().userError?.message).toBe(en.app.pageConditionNoMatch);
  });

  it("switches conditional pages per batch record in a batch PDF", async () => {
    const pages: Page[] = [
      { objects: [text("general")] },
      { objects: [text("vip")], printCondition: condition("VIP") },
    ];
    useLabelStore.setState({
      pages,
      variables: [variable as never],
      dataset: dataset([["VIP"], ["A"], ["VIP"]]) as never,
      columnMapping: mapping as never,
      currentPageIndex: 0,
    });
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportBatchPdf();
      await new Promise((r) => setTimeout(r, 450));
    });
    expect(renderLabelMono).toHaveBeenCalledTimes(5);
    expect(Array.from({ length: 5 }, (_, i) => jobAt(i).objects[0]?.id)).toEqual([
      "general", "vip", "general", "general", "vip",
    ]);
    expect(Array.from({ length: 5 }, (_, i) => jobAt(i).active?.records[0]?.[0])).toEqual([
      "VIP", "VIP", "A", "VIP", "VIP",
    ]);
    expect(pdfPagesAt(0)).toHaveLength(5);
    expect(saveFile).toHaveBeenCalledWith(expect.any(Blob), expect.objectContaining({ filename: "label-batch.pdf" }));
  });

  it("keeps the current page per print start for batch PDF without conditions", async () => {
    useLabelStore.setState({
      pages: [{ objects: [text("a")] }, { objects: [text("b")] }] as Page[],
      variables: [variable as never],
      dataset: dataset([["A"], ["B"]]) as never,
      columnMapping: mapping as never,
      currentPageIndex: 1,
    });
    renderLabelMono.mockResolvedValue(raster);
    const { result } = renderHook(() => usePdfExport({ current: null }));
    await act(async () => {
      result.current.exportBatchPdf();
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(renderLabelMono).toHaveBeenCalledTimes(2);
    expect(Array.from({ length: 2 }, (_, i) => jobAt(i).objects[0]?.id)).toEqual(["b", "b"]);
    expect(Array.from({ length: 2 }, (_, i) => jobAt(i).active?.records[0]?.[0])).toEqual(["A", "B"]);
  });
});
