import type { PrinterBinding } from "@lwlabel/core/types/PrinterBinding";

/** Whether the target names a real device/address. A bare transport with no
 *  address is the factory default and is not worth writing into a `.lw`. */
export function hasPrinterBinding(target: PrinterBinding): boolean {
  switch (target.transport) {
    case "network":
      return target.host.trim() !== "";
    case "local":
      return target.localPrinter.trim() !== "";
    case "usb":
      return target.usbId.trim() !== "";
    case "server":
      return target.serverPrinter.trim() !== "";
    case "browserprint":
      return target.browserPrintUid.trim() !== "";
  }
}

/** Human-readable name for notices: address for network, queue/device name otherwise. */
export function printerBindingLabel(target: PrinterBinding): string {
  switch (target.transport) {
    case "network":
      return target.host.trim() ? `${target.host.trim()}:${target.port}` : "";
    case "local":
      return target.localPrinter;
    case "usb":
      return target.usbId;
    case "server":
      return target.serverPrinter;
    case "browserprint":
      return target.browserPrintUid;
  }
}

/** What a `.lw` save writes: a shallow copy while a printer is actually bound,
 *  null otherwise (the field is omitted from the file). */
export function printerBindingForSave(target: PrinterBinding): PrinterBinding | null {
  return hasPrinterBinding(target) ? { ...target } : null;
}