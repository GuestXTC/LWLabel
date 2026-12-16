import { z } from "zod";

/** Ways a job can leave the app. Mirrors the app's PrintTransport union; kept
 *  in core so a design file can carry the printer binding without core
 *  depending on app code. */
export const PRINTER_TRANSPORTS = ["network", "browserprint", "local", "usb", "server"] as const;

/** How a Windows queue is driven (auto lets the printer profile table decide). */
export const LOCAL_PRINT_CHANNELS = ["auto", "native", "raw", "gdi"] as const;

/** The selected printer target as stored in a `.lw` design file. Only the
 *  connection choices travel with the design; the printer profile (EEVEE
 *  settings, setup script, uploaded graphics) stays per installation. A
 *  malformed binding is dropped on load like `dataSource`, never rejects the
 *  whole design. */
export const printerBindingSchema = z.object({
  transport: z.enum(PRINTER_TRANSPORTS),
  host: z.string(),
  port: z.number().int().min(1).max(65535),
  usbId: z.string(),
  browserPrintUid: z.string(),
  localPrinter: z.string(),
  serverPrinter: z.string(),
  localChannel: z.enum(LOCAL_PRINT_CHANNELS),
  profileId: z.string(),
}).refine((b) => {
  switch (b.transport) {
    case "network":
      return b.host.trim() !== "";
    case "local":
      return b.localPrinter.trim() !== "";
    case "usb":
      return b.usbId.trim() !== "";
    case "server":
      return b.serverPrinter.trim() !== "";
    case "browserprint":
      return b.browserPrintUid.trim() !== "";
  }
}, { message: "printer binding must name an address or device" });

export type PrinterBinding = z.infer<typeof printerBindingSchema>;