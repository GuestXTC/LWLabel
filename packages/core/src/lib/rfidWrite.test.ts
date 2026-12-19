import { describe, expect, it } from "vitest";
import { generateBatchZpl, generateMultiPageZPL } from "./zplGenerator";
import { resolveRfidData, rfidWriteCommand, sanitizeRfidData } from "./rfidWrite";
import { importZplText } from "./zplImportService";
import { designAsPageLabel } from "../types/LabelConfig";

const sheet = { widthMm: 100, heightMm: 60, dpmm: 8 };

const base = {
  operation: "W" as const,
  format: "H" as const,
  block: 0,
  length: 8,
  bank: "E" as const,
  data: "1a2b3c4d",
};

describe("rfidWrite", () => {
  it("sanitizes literal data per format and keeps variable markers", () => {
    expect(sanitizeRfidData("H", "1a2b^~3c4d\n")).toBe("1A2B3C4D");
    expect(sanitizeRfidData("A", "AB^~C\n")).toBe("ABC");
    expect(sanitizeRfidData("A", "«epc»-^x")).toBe("«epc»-x");
    expect(resolveRfidData("«epc»", "H", (name) => (name === "epc" ? "a0b1" : undefined))).toBe("A0B1");
  });

  it("builds the ^RF field command", () => {
    expect(rfidWriteCommand(base)).toBe("^RFW,H,0,8,E^FD1A2B3C4D^FS");
    expect(rfidWriteCommand({ ...base, operation: "L", bank: "3" })).toBe("^RFL,H,0,8,3^FD1A2B3C4D^FS");
  });

  it("emits the encoding command and resolves variables from the row", () => {
    const zpl = generateMultiPageZPL({ ...sheet, rfidWrite: { ...base, data: "«epc»" } }, [
      { objects: [] },
    ], [{ id: "v1", name: "epc", fnNumber: 1, defaultValue: "00112233" } as never]);
    expect(zpl).toContain("^RFW,H,0,8,E^FD00112233^FS");
  });

  it("encodes each record's own value in a batch job", () => {
    const variables = [{ id: "v1", name: "epc", fnNumber: 1, defaultValue: "00000000" }] as never;
    const objects = [{ id: "t1", type: "text", x: 10, y: 10, props: { content: "«epc»", fontHeight: 20, fontWidth: 20 } }] as never;
    const zpl = generateBatchZpl(
      designAsPageLabel({ ...sheet, rfidWrite: { ...base, data: "«epc»" } } as never),
      objects,
      variables,
      { headers: ["EPC"], rows: [["a1b2"], ["c3d4"]] },
      { bindings: { v1: "EPC" } },
    );
    expect(zpl).toContain("^RFW,H,0,8,E^FDA1B2^FS");
    expect(zpl).toContain("^RFW,H,0,8,E^FDC3D4^FS");
    expect(zpl).not.toContain("^RFW,H,0,8,E^FD00000000^FS");
  });

  it("emits prepeel on ^MM and cut-after-void on ^PQ, and imports them back", () => {
    const zpl = generateMultiPageZPL(
      { ...sheet, mediaMode: "V", mediaModePrepeel: "Y", cutAfterVoid: "Y", pauseCount: 2, printQuantity: 3 },
      [{ objects: [] }],
      [],
    );
    expect(zpl).toContain("^MMV,Y");
    expect(zpl).toContain("^PQ3,2,0,N,Y");
    const imported = importZplText(zpl, 8);
    expect(imported.labelConfig.mediaMode).toBe("V");
    expect(imported.labelConfig.mediaModePrepeel).toBe("Y");
    expect(imported.labelConfig.cutAfterVoid).toBe("Y");
  });

  it("round-trips a modeled ^RF write in a format built from the write itself", () => {
    const zpl = generateMultiPageZPL({ ...sheet, rfidWrite: base }, [{ objects: [] }], []);
    expect(zpl).toContain("^RFW,H,0,8,E^FD1A2B3C4D^FS");
    const imported = importZplText(zpl, 8);
    expect(imported.labelConfig.rfidWrite).toEqual({ ...base, data: "1A2B3C4D" });
    expect(generateMultiPageZPL({ ...sheet, ...imported.labelConfig }, imported.pages, imported.variables)).toBe(zpl);
  });

  it("keeps malformed legacy ^RF fields as raw replay", () => {
    const raw = "^XA\n^RFW,H^FD12^FS\n^XZ";
    const imported = importZplText(raw, 8);
    expect(imported.labelConfig.rfidWrite).toBeUndefined();
    expect(generateMultiPageZPL({ ...sheet, ...imported.labelConfig }, imported.pages, imported.variables)).toBe(raw);
  });
});