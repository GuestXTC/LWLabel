// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { useLabelStore } from "../../store/labelStore";
import { DEFAULT_PRINT_TARGET } from "../../lib/printTarget";
import { getDocuments } from "../../lib/documentTabs";
import { PrinterSetupWizard } from "./PrinterSetupWizard";

const mocks = vi.hoisted(() => ({
  local: {
    devices: [
      {
        system_name: "QR-588 LABEL",
        name: "QR-588",
        driver_name: "TSC Printer",
        port_name: "USB001",
      },
    ],
    options: [{ value: "QR-588 LABEL", label: "QR-588" }],
    present: true,
    selectedId: "QR-588 LABEL",
    select: vi.fn(),
    loading: false,
    error: null as string | null,
    refresh: vi.fn(async () => undefined),
  },
  printTestPage: vi.fn(),
  previewTestPage: vi.fn(() => ({ svg: "<svg xmlns='http://www.w3.org/2000/svg'></svg>" })),
}));

vi.mock("../../hooks/usePrintDevices", () => ({
  useLocalPrinters: () => mocks.local,
}));

vi.mock("../../lib/printChannel", () => ({
  listProfiles: async () => [
    { id: "qr588", vendor: "QR", pdl: ["tspl"], dpi: [203], maxWidthMm: 72 },
    { id: "zebra-zd421", vendor: "Zebra", pdl: ["zpl"], dpi: [203, 300], maxWidthMm: 104 },
  ],
  resolvePrinterProfile: async () => ({
    profile: { id: "qr588", vendor: "QR", pdl: ["tspl"], dpi: [203], maxWidthMm: 72 },
    channel: "native",
    reason: "profile:qr588",
  }),
  pickChannel: (asked: string, resolved: string) => (asked === "auto" ? resolved : asked),
}));

vi.mock("../../lib/printerPrintActions", () => ({
  previewTestPage: (...args: unknown[]) => mocks.previewTestPage(...(args as [])),
  printTestPage: (...args: unknown[]) => mocks.printTestPage(...args),
  targetProtocol: () => "tspl",
}));

vi.mock("../../lib/printerTestPage", () => ({
  testPagePreviewUrl: () => "data:image/svg+xml,test",
}));

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  mocks.printTestPage.mockReset();
  mocks.printTestPage.mockResolvedValue({ kind: "sent" });
  useLabelStore.setState({
    locale: "zh-hans",
    printerSetupDone: false,
    printerSetupOpen: true,
    printTarget: { ...DEFAULT_PRINT_TARGET, localPrinter: "QR-588 LABEL" },
  });
});

describe("PrinterSetupWizard", () => {
  it("shows detected printer, identified model and the test page preview", async () => {
    render(<PrinterSetupWizard />);
    expect(screen.getByText("QR-588")).toBeDefined();
    await waitFor(() => expect(screen.getByText("已识别：QR qr588")).toBeDefined());
    expect(screen.getByText(/TSPL 标签机 · 203 dpi/)).toBeDefined();
    expect(screen.getByAltText("测试页预览")).toBeDefined();
  });

  it("lets the user skip and remembers the choice without creating a label", () => {
    expect(getDocuments().tabs.length).toBe(0);
    render(<PrinterSetupWizard />);
    fireEvent.click(screen.getByText("稍后再说"));
    expect(useLabelStore.getState().printerSetupDone).toBe(true);
    expect(useLabelStore.getState().printerSetupOpen).toBe(false);
    expect(getDocuments().tabs.length).toBe(0);
  });

  it("applies the chosen paper preset, prints the test page and seeds a blank label", async () => {
    render(<PrinterSetupWizard />);
    await waitFor(() => expect(screen.getByText("已识别：QR qr588")).toBeDefined());

    fireEvent.click(screen.getByText("100 × 70 mm"));
    expect((screen.getByLabelText("宽 (mm)") as HTMLInputElement).value).toBe("100");
    expect((screen.getByLabelText("高 (mm)") as HTMLInputElement).value).toBe("70");

    fireEvent.click(screen.getByText("打印测试页"));
    await waitFor(() => expect(mocks.printTestPage).toHaveBeenCalledTimes(1));
    expect(mocks.printTestPage).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "local",
        printer: "QR-588 LABEL",
        channel: "native",
        profile: expect.objectContaining({ id: "qr588" }),
      }),
      { widthMm: 100, heightMm: 70, dpi: 203 },
      "native",
    );
    await waitFor(() => expect(screen.getByText(/已发送到 QR-588/)).toBeDefined());

    await act(async () => {
      fireEvent.click(screen.getByText("完成，开始设计"));
    });
    expect(useLabelStore.getState().printerSetupDone).toBe(true);
    expect(useLabelStore.getState().printerSetupOpen).toBe(false);
    expect(getDocuments().tabs.length).toBe(1);
    expect(useLabelStore.getState().label.widthMm).toBe(100);
    expect(useLabelStore.getState().label.heightMm).toBe(70);
    expect(useLabelStore.getState().label.dpmm).toBe(8);
  });

  it("warns when the label is wider than the matched printer and reports send errors", async () => {
    mocks.printTestPage.mockResolvedValue({ kind: "error", message: "printer offline" });
    render(<PrinterSetupWizard />);
    await waitFor(() => expect(screen.getByText("已识别：QR qr588")).toBeDefined());

    fireEvent.change(screen.getByLabelText("宽 (mm)"), { target: { value: "100" } });
    expect(screen.getByText(/最大打印宽度 72 mm/)).toBeDefined();

    fireEvent.click(screen.getByText("打印测试页"));
    await waitFor(() => expect(screen.getByText(/发送失败：printer offline/)).toBeDefined());
  });

  it("shows guidance instead of a test button when no local printer exists", () => {
    mocks.local.devices = [];
    const saved = mocks.local.selectedId;
    mocks.local.selectedId = "";
    useLabelStore.setState({ printTarget: { ...DEFAULT_PRINT_TARGET } });
    render(<PrinterSetupWizard />);
    expect(screen.getByText("没有检测到本地打印机")).toBeDefined();
    expect((screen.getByText("打印测试页") as HTMLButtonElement).disabled).toBe(true);
    mocks.local.devices = (
      // restore for any later test in this file
      [
        {
          system_name: "QR-588 LABEL",
          name: "QR-588",
          driver_name: "TSC Printer",
          port_name: "USB001",
        },
      ]
    );
    mocks.local.selectedId = saved;
  });
});
