import type { Channel } from "@tauri-apps/api/core";
import { isDesktopShell } from "./platform";
import { errorMessage } from "./errorMessage";
import type { StreamDoneResult } from "./replyStream";

/** Mirrors the Rust UsbPrinter DTO (one USB printer). */
export interface UsbPrinter {
  id: string;
  name: string;
  vendor_id: string;
}

/** The invoke-rejection member shared by the USB result unions. */
interface UsbError {
  kind: "error";
  message: string;
}

export type UsbPrintResult =
  | { kind: "sent" }
  | { kind: "permission_denied" }
  | { kind: "not_found" }
  | UsbError;

/** Mirrors the Rust UsbQueryResult; `error` covers the invoke rejection. */
export type UsbQueryResult =
  | StreamDoneResult
  | { kind: "permission_denied" }
  | { kind: "not_found" }
  | UsbError;

/** Hint only for sorting/labels: the Zebra USB vendor id. */
export function isLikelyZebra(p: UsbPrinter): boolean {
  return p.vendor_id.toLowerCase() === "0a5f";
}

/** Desktop shell or a browser with WebUSB/Web Bluetooth (mobile Chrome/Bluefy). */
export async function listUsbPrinters(): Promise<UsbPrinter[]> {
  if (isDesktopShell) {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<UsbPrinter[]>("list_usb_printers");
  }
  const { listWebDirectPrinters } = await import("./webDirectPrint");
  return await listWebDirectPrinters();
}

/** Desktop guard + lazy Tauri import; a rejection folds into the union's
 *  `error` member. */
async function invokeUsbCommand<R>(
  cmd: string,
  args: Record<string, unknown>,
): Promise<R | UsbError> {
  if (!isDesktopShell) return { kind: "error", message: "USB printing requires the desktop app" };
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<R>(cmd, args);
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
}

export async function sendZplUsb(id: string, zpl: string): Promise<UsbPrintResult> {
  if (!isDesktopShell) {
    const { sendWebDirectPrinter } = await import("./webDirectPrint");
    return await sendWebDirectPrinter(id, new TextEncoder().encode(zpl));
  }
  return await invokeUsbCommand<UsbPrintResult>("send_zpl_usb", { device: id, zpl });
}

/** Raw bytes (TSPL bitmap, ESC/POS, calibration) over the same direct path. */
export async function sendRawUsb(id: string, data: Uint8Array): Promise<UsbPrintResult> {
  if (!isDesktopShell) {
    const { sendWebDirectPrinter } = await import("./webDirectPrint");
    return await sendWebDirectPrinter(id, data);
  }
  return await invokeUsbCommand<UsbPrintResult>("send_raw_usb", { device: id, data: Array.from(data) });
}

/** Adds one authorized WebUSB/Web Bluetooth printer from a browser user gesture. */
export async function requestWebDirectPrinter(kind: "usb" | "bluetooth"): Promise<UsbPrinter | null> {
  if (isDesktopShell) return null;
  const { requestWebDirectPrinter: request } = await import("./webDirectPrint");
  return await request(kind);
}

export function queryZplUsb(id: string, zpl: string, deadlineMs: number, onChunk: Channel<string>): Promise<UsbQueryResult> {
  return invokeUsbCommand<UsbQueryResult>("query_zpl_usb", { device: id, zpl, deadlineMs, onChunk });
}

export async function setupUsbAccess(): Promise<void> {
  if (!isDesktopShell) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("setup_usb_access");
}
