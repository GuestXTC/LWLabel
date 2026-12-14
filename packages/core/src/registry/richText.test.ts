import { describe, expect, it } from "vitest";
import { getEntry, type LeafObject } from ".";
import type { LabelObject } from "../types/Group";
import type { RichTextProps } from "./richText";

const rich = (props: RichTextProps): LeafObject =>
  ({ id: "rt", type: "richText", x: 10, y: 20, rotation: 0, props } as LabelObject as LeafObject);

const baseProps: RichTextProps = {
  runs: [
    { id: "r1", text: "Hello" },
    { id: "r2", text: "World", bold: true },
  ],
  fontHeight: 30,
  fontWidth: 0,
  rotation: "N",
  align: "L",
};

describe("richText registry", () => {
  it("emits one positioned field per segment", () => {
    const zpl = getEntry("richText")!.toZPL!(rich(baseProps));
    // Two runs → two separate ^FO fields.
    expect((zpl.match(/\^FO/g) ?? []).length).toBe(2);
    // First field starts at the object anchor.
    expect(zpl).toContain("^FO10,20");
    // Each carries its own field data.
    expect(zpl).toContain("^FDHello^FS");
    expect(zpl).toContain("^FDWorld^FS");
  });

  it("emits a bold run with the same font command (bold is canvas/raster only)", () => {
    const zpl = getEntry("richText")!.toZPL!(rich(baseProps));
    // ZPL has no bold command, so both segments share the ^A0 font.
    expect((zpl.match(/\^A0/g) ?? []).length).toBe(2);
  });

  it("emits ^FR on every field when reverse is on", () => {
    const zpl = getEntry("richText")!.toZPL!(rich({ ...baseProps, reverse: true }));
    expect((zpl.match(/\^FR/g) ?? []).length).toBe(2);
  });
});
