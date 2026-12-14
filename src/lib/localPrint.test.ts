import { describe, expect, it } from "vitest";
import { printerKind, type LocalPrinter } from "./localPrint";

const printer = (name: string, driver: string, port: string): LocalPrinter => ({
  system_name: name,
  name,
  driver_name: driver,
  port_name: port,
});

describe("printerKind", () => {
  it("keeps an ordinary USB office printer out of the label group", () => {
    expect(printerKind(printer("HP Smart Tank 510 series", "HP Smart Tank 510 series", "USB008"))).toBe("other");
  });

  it("still recognises a QR-588 label queue on USB by its driver", () => {
    expect(printerKind(printer("50X40", "QR-588BT LABEL", "USB006"))).toBe("label");
  });

  it("keeps a raw label port in the label group when the driver says nothing", () => {
    expect(printerKind(printer("Barcode 100X70", "Generic Printer", "RAW:9100"))).toBe("label");
  });
});
