import { describe, expect, it, vi, afterEach } from "vitest";
import { useLabelStore } from "../labelStore";
import { DEFAULT_PRINT_TARGET } from "../../lib/printTarget";
import type { PrinterBinding } from "@lwlabel/core/types/PrinterBinding";
import { listLocalPrinters } from "../../lib/localPrint";
import { listUsbPrinters } from "../../lib/usbPrint";

vi.mock("../../lib/localPrint", () => ({ listLocalPrinters: vi.fn() }));
vi.mock("../../lib/usbPrint", () => ({ listUsbPrinters: vi.fn() }));

afterEach(() => {
  vi.mocked(listLocalPrinters).mockReset();
  vi.mocked(listUsbPrinters).mockReset();
  useLabelStore.setState({ printTarget: DEFAULT_PRINT_TARGET, printerNotice: null });
});

const binding = (over: Partial<PrinterBinding>): PrinterBinding => ({ ...DEFAULT_PRINT_TARGET, ...over });

describe("printTargetSlice", () => {
  it("merges a patch and stays out of the undo history", () => {
    useLabelStore.setState({ printTarget: DEFAULT_PRINT_TARGET });
    useLabelStore.temporal.getState().clear();
    useLabelStore.getState().setPrintTarget({ transport: "usb", usbId: "usb-1" });
    expect(useLabelStore.getState().printTarget).toEqual({ ...DEFAULT_PRINT_TARGET, transport: "usb", usbId: "usb-1" });
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(0);
  });

  it("applies a network printer binding immediately and clears any notice", async () => {
    const target = binding({ transport: "network", host: "192.168.1.50", port: 9100 });
    useLabelStore.setState({ printerNotice: "old" });
    useLabelStore.getState().applyDesignPrinter(target);
    expect(useLabelStore.getState().printTarget).toEqual(target);
    expect(useLabelStore.getState().printerNotice).toBeNull();
  });

  it("restores a local printer binding when this machine has that queue", async () => {
    vi.mocked(listLocalPrinters).mockResolvedValue([
      { system_name: "Zebra ZD230", name: "Zebra ZD230", driver_name: "", port_name: "USB001" },
    ]);
    const target = binding({ transport: "local", localPrinter: "Zebra ZD230", localChannel: "raw" });
    useLabelStore.getState().applyDesignPrinter(target);
    await vi.waitFor(() => expect(useLabelStore.getState().printTarget).toEqual(target));
    expect(useLabelStore.getState().printerNotice).toBeNull();
  });

  it("keeps the current printer and names the missing local printer in a notice", async () => {
    vi.mocked(listLocalPrinters).mockResolvedValue([
      { system_name: "Other", name: "Other", driver_name: "", port_name: "USB001" },
    ]);
    const before = binding({ transport: "network", host: "10.0.0.8", port: 9100 });
    useLabelStore.setState({ printTarget: before, printerNotice: null });
    const target = binding({ transport: "local", localPrinter: "Zebra ZD230" });
    useLabelStore.getState().applyDesignPrinter(target);
    await vi.waitFor(() => expect(useLabelStore.getState().printerNotice).toBe("Zebra ZD230"));
    expect(useLabelStore.getState().printTarget).toEqual(before);
  });

  it("prompts when a saved USB printer is not attached", async () => {
    vi.mocked(listUsbPrinters).mockResolvedValue([]);
    const target = binding({ transport: "usb", usbId: "usb-42" });
    useLabelStore.getState().applyDesignPrinter(target);
    await vi.waitFor(() => expect(useLabelStore.getState().printerNotice).toBe("usb-42"));
  });

  it("manual selection clears the missing-printer notice", async () => {
    useLabelStore.setState({ printerNotice: "Zebra ZD230" });
    useLabelStore.getState().setPrintTarget({ transport: "network", host: "10.0.0.9" });
    expect(useLabelStore.getState().printerNotice).toBeNull();
  });

  it("loadDesignText restores the printer carried by a .lw file", async () => {
    const target = binding({ transport: "network", host: "192.168.1.77", port: 9100 });
    const json = JSON.stringify({
      schemaVersion: 7,
      label: { widthMm: 100, heightMm: 60, dpmm: 8 },
      pages: [{ objects: [] }],
      printer: target,
    });
    expect(useLabelStore.getState().loadDesignText(json)).toBe(true);
    expect(useLabelStore.getState().printTarget).toEqual(target);
  });
});