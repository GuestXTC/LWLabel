// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useLabelStore } from "../../store/labelStore";
import { printStationStrings } from "../../locales/printStationStrings";
import type { PrintFormDefinition } from "@lwlabel/core/types/PrintForm";
import type { Variable } from "@lwlabel/core/types/Variable";

vi.mock("../../hooks/usePrintWays", () => ({
  usePrintWays: () => ({
    offered: ["local"],
    way: "local",
    tab: "local",
    choose: vi.fn(),
    devices: { local: { devices: [], selectedId: "", select: vi.fn(), loading: false, refresh: vi.fn(), options: [] } },
  }),
}));

vi.mock("../../hooks/useDocumentQuery", () => ({
  useDocumentQuery: () => ({ sample: "", query: { labels: 1, variables: [], unsupported: [] } }),
}));

vi.mock("../../hooks/usePreflightGate", () => ({
  usePreflightGate: () => async () => ({ status: "ok" }),
}));

vi.mock("../Output/ZebraWayPanel", () => ({
  ZebraWayPanel: ({ onBeforeSend, onPrintImage }: { onBeforeSend?: () => Promise<boolean>; onPrintImage?: () => Promise<void> }) => (
    <button
      type="button"
      onClick={() => {
        void (async () => {
          const ok = await (onBeforeSend?.() ?? Promise.resolve(true));
          if (ok) await onPrintImage?.();
        })();
      }}
    >
      mock-send
    </button>
  ),
}));

vi.mock("../Output/LabelPreview", () => ({
  LabelPreview: () => <div data-testid="station-preview" />,
}));

import { PrintStationModal } from "./PrintStationModal";

const variables: Variable[] = [{ id: "v1", name: "sku", fnNumber: 1, defaultValue: "" }];

const printForm: PrintFormDefinition = {
  fields: [{ id: "f1", variableId: "v1", type: "text", required: true, options: [] }],
};

const facts = {
  hasObjects: true,
  documentEmits: true,
  sourceEditing: false,
  canBatchExport: false,
  canBatchPdf: false,
  pdfCurrentPageOnly: false,
  batchRowCount: 0,
};

const props = () => ({
  zpl: () => "^XA^XZ",
  facts,
  onPrintImage: vi.fn(() => Promise.resolve()),
});

beforeEach(() => {
  useLabelStore.setState({
    locale: "zh-hans",
    variables,
    printForm,
    runtimeAnswers: null,
    printStationOpen: true,
  });
});

afterEach(cleanup);

describe("PrintStationModal", () => {
  it("blocks printing when a required field is empty and applies answers after filling it", async () => {
    const p = props();
    render(<PrintStationModal {...p} />);
    const ps = printStationStrings("zh-hans");
    expect(screen.getByText(ps.title)).toBeTruthy();

    fireEvent.click(screen.getByText("mock-send"));
    expect(await screen.findByText(ps.fillRequired)).toBeTruthy();
    expect(p.onPrintImage).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "SKU-1" } });
    expect(useLabelStore.getState().runtimeAnswers).toEqual({ f1: "SKU-1" });

    fireEvent.click(screen.getByText("mock-send"));
    await vi.waitFor(() => expect(p.onPrintImage).toHaveBeenCalled());
  });

  it("closes from the header button, clearing runtime answers", () => {
    const p = props();
    render(<PrintStationModal {...p} />);
    fireEvent.click(screen.getByTestId("print-station-close"));
    expect(useLabelStore.getState().printStationOpen).toBe(false);
    expect(useLabelStore.getState().runtimeAnswers).toBeNull();
  });

  it("shows the shared print quantity field on the print station", () => {
    render(<PrintStationModal {...props()} />);
    expect((screen.getByLabelText("Print quantity") as HTMLInputElement).value).toBe("1");
  });

  it("explains when the design has no print form yet", () => {
    useLabelStore.setState({ printForm: null });
    render(<PrintStationModal {...props()} />);
    expect(screen.getByText(printStationStrings("zh-hans").noFormTitle)).toBeTruthy();
  });
});