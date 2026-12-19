// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { WayPanel } from "./ZebraWayPanel.testkit";

vi.mock("../../lib/platform", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isDesktopShell: false,
  isMacDesktop: false,
}));
vi.mock("../../lib/localPrint", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listLocalPrinters: vi.fn().mockResolvedValue([]),
}));
const requestWebDirectPrinter = vi.fn().mockResolvedValue({ id: "webusb:0a5f:0166:d0", name: "Zebra ZD230", vendor_id: "0a5f" });
vi.mock("../../lib/usbPrint", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listUsbPrinters: vi.fn().mockResolvedValue([]),
  requestWebDirectPrinter: (...args: unknown[]) => requestWebDirectPrinter(...args),
  sendZplUsb: vi.fn().mockResolvedValue({ kind: "sent" }),
  setupUsbAccess: vi.fn(),
}));

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window.navigator, "usb");
  requestWebDirectPrinter.mockClear();
});

it("offers USB and Bluetooth pairing buttons in a browser with direct support", async () => {
  Object.defineProperty(window.navigator, "usb", {
    value: { getDevices: async () => [], requestDevice: async () => undefined },
    configurable: true,
  });
  const r = render(<WayPanel way="usb" zpl={() => "^XA^XZ"} />);

  const usbButton = r.getByRole("button", { name: /USB/ });
  const btButton = r.getByRole("button", { name: /Bluetooth/ });
  expect(usbButton).toBeTruthy();
  expect(btButton).toBeTruthy();

  fireEvent.click(usbButton);
  await waitFor(() => expect(requestWebDirectPrinter).toHaveBeenCalledWith("usb"));

  fireEvent.click(btButton);
  await waitFor(() => expect(requestWebDirectPrinter).toHaveBeenCalledWith("bluetooth"));
});