// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { IndustryCodesModal } from "./IndustryCodesModal";
import { useLabelStore } from "../../store/labelStore";
import { resetGs1AiOverlay } from "@lwlabel/core/lib/gs1";

afterEach(cleanup);

const baseObjects = () => [
  { id: "dm", type: "datamatrix", x: 0, y: 0, rotation: 0, props: { content: "", gs1: false } },
  { id: "c128", type: "code128", x: 0, y: 0, rotation: 0, props: { content: "", gs1: false } },
];

beforeEach(() => {
  localStorage.clear();
  resetGs1AiOverlay();
  useLabelStore.setState({
    locale: "en",
    label: { widthMm: 60, heightMm: 40, dpmm: 8 },
    pages: [{ objects: baseObjects() }],
    currentPageIndex: 0,
    selectedIds: [],
  } as never);
});

const objectProps = (id: string) =>
  (useLabelStore.getState().pages[0]?.objects.find((o) => o.id === id) as unknown as { props: Record<string, unknown> }).props;

describe("IndustryCodesModal", () => {
  it("inserts an EU FMD GS1 DataMatrix on the canvas", () => {
    render(<IndustryCodesModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Insert barcode" }));
    const objects = useLabelStore.getState().pages[0]?.objects ?? [];
    expect(objects.length).toBe(3);
    const inserted = objects[2] as unknown as { type: string; props: Record<string, unknown> };
    expect(inserted.type).toBe("datamatrix");
    expect(inserted.props.gs1).toBe(true);
    expect(inserted.props.content).toBe("010950110153000321SN123456\u001d10LOT9\u001d17271231");
  });

  it("applies HIBC LIC to the selected Code 128 and blocks incompatible targets", () => {
    useLabelStore.setState({
      selectedIds: ["txt"],
      pages: [{ objects: [...baseObjects(), { id: "txt", type: "text", x: 0, y: 0, rotation: 0, props: { content: "hi" } }] }],
    } as never);
    render(<IndustryCodesModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /HIBC LIC/ }));
    expect((screen.getByRole("button", { name: "Apply to selected barcode" }) as HTMLButtonElement).disabled).toBe(true);
    act(() => { useLabelStore.setState({ selectedIds: ["c128"] } as never); });
    const apply = screen.getByRole("button", { name: "Apply to selected barcode" }) as HTMLButtonElement;
    expect(apply.disabled).toBe(false);
    fireEvent.click(apply);
    expect(objectProps("c128").content).toBe("+A99912345/$$52001510X33");
    expect(objectProps("c128").gs1).toBe(false);
  });

  it("applies DPM presets with label-density module size and GS1 flag", () => {
    useLabelStore.setState({ selectedIds: ["dm"] } as never);
    render(<IndustryCodesModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /DPM presets/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apply to selected barcode" }));
    expect(objectProps("dm")).toMatchObject({ gs1: true, dimension: 2, quality: 200 });
    expect(String(objectProps("dm").content)).toContain("0109501101530003");
  });

  it("validates and activates an AI catalog update from the catalog tab", () => {
    render(<IndustryCodesModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "AI catalog update" }));
    const update = {
      format: "lwlabel-gs1-ai-update",
      version: "2026.12",
      entries: [{ ai: "974", kind: "varNum", len: 6, group: "internal", title: "UI test code" }],
    };
    fireEvent.change(screen.getByPlaceholderText(/paste the update JSON/), { target: { value: JSON.stringify(update) } });
    fireEvent.click(screen.getByRole("button", { name: "Validate & apply" }));
    expect(localStorage.getItem("lwlabel.gs1.aiOverlay")).toContain("UI test code");
    expect(screen.getByText(/Applied 1 AI entries/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restore bundled catalog" }));
    expect(localStorage.getItem("lwlabel.gs1.aiOverlay")).toBeNull();
    expect(screen.getByText("Bundled AI catalog restored.")).toBeTruthy();
  });

  it("shows errors and disables insert for invalid input", () => {
    render(<IndustryCodesModal onClose={vi.fn()} />);
    const serial = screen.getByLabelText("Serial number");
    fireEvent.change(serial, { target: { value: "" } });
    expect((screen.getByRole("button", { name: "Insert barcode" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Serial number \(21\) is required/)).toBeTruthy();
  });
});