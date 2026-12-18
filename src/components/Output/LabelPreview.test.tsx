// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, render, waitFor, cleanup } from "@testing-library/react";
import { LabelPreview } from "./LabelPreview";
import { useLabelStore } from "../../store/labelStore";

// jsdom has no blob URLs, and the preview only needs them to tell one shot from the next.
const createObjectURL = vi.fn(() => "blob:preview");
const revokeObjectURL = vi.fn();
vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));

afterEach(cleanup);

beforeEach(() => {
  createObjectURL.mockClear();
  act(() => {
    useLabelStore.setState({ label: { widthMm: 50, heightMm: 30, dpmm: 8 }, pages: [{ objects: [] }], currentPageIndex: 0 });
  });
});

const png = () => new Blob(["png"], { type: "image/png" });

describe("LabelPreview", () => {
  it("shoots the canvas once when it opens", async () => {
    const capture = vi.fn(async () => png());
    render(<LabelPreview capturePreview={capture} />);

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(capture).toHaveBeenCalledTimes(1);
  });

  // 打印数量只进 ^PQ，不改画出来的像素；每敲一个数字都重拍一次画布，
  // 预览就会在指针下重新加载并重新适配。
  it("holds the shot and the fit while the print quantity is typed", async () => {
    const capture = vi.fn(async () => png());
    const r = render(<LabelPreview capturePreview={capture} />);
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    const zoom = r.getByText(/%$/).textContent;

    act(() => {
      useLabelStore.getState().setLabelConfig({ printQuantity: 5 });
    });

    expect(capture).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(r.getByText(/%$/).textContent).toBe(zoom);
  });

  it("shoots again when the drawing changes", async () => {
    const capture = vi.fn(async () => png());
    render(<LabelPreview capturePreview={capture} />);
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));

    act(() => {
      useLabelStore.setState({ pages: [{ objects: [{ id: "t1" } as never] }] });
    });

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(2));
    expect(capture).toHaveBeenCalledTimes(2);
  });

  // A design imported from ZPL carries per-page overlays; the first config edit
  // repackages `pages` while the drawn objects stay put.
  it("holds the shot when a config edit repackages the pages", async () => {
    const drawn = [{ objects: [{ id: "t1" } as never] }];
    act(() => {
      useLabelStore.setState({ pages: drawn });
    });
    const capture = vi.fn(async () => png());
    render(<LabelPreview capturePreview={capture} />);
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));

    act(() => {
      useLabelStore.setState({ pages: drawn.map((p) => ({ ...p })) });
      useLabelStore.getState().setLabelConfig({ printQuantity: 3 });
    });

    expect(capture).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("shoots again when the label size changes", async () => {
    const capture = vi.fn(async () => png());
    render(<LabelPreview capturePreview={capture} />);
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));

    act(() => {
      useLabelStore.setState({ label: { ...useLabelStore.getState().label, widthMm: 100, heightMm: 60 } });
    });

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(2));
    expect(capture).toHaveBeenCalledTimes(2);
  });
});