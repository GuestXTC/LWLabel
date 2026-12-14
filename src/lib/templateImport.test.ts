import { describe, expect, it } from "vitest";
import { designFileFromText } from "./templateImport";

const ZPL = "^XA\n^PW400\n^FO20,20^A0N,30,30^FDM1 验收^FS\n^FO20,80^BCN,60,Y,N,N^FD12345678^FS\n^XZ";

const DESIGN = {
  schemaVersion: 1,
  label: { widthMm: 50, heightMm: 40, dpmm: 8 },
  pages: [{ id: "p1", objects: [{ id: "o1", type: "text", x: 8, y: 8, props: { content: "x" } }] }],
  variables: [],
};

describe("designFileFromText", () => {
  it("takes a saved design as-is", () => {
    expect(designFileFromText(JSON.stringify(DESIGN))).toEqual(DESIGN);
  });

  it("parses raw ZPL through the canvas importer, without opening a document", () => {
    const made = designFileFromText(ZPL) as { label: { widthMm: number }; pages: { objects: { type: string }[] }[] };
    expect(made).not.toBeNull();
    expect(made.label.widthMm).toBeGreaterThan(0);
    expect(made.pages.length).toBeGreaterThanOrEqual(1);
    expect(made.pages[0]?.objects.map((o) => o.type)).toContain("code128");
  });

  it("tolerates a BOM in front of the ZPL", () => {
    expect(designFileFromText(`\uFEFF${ZPL}`)).not.toBeNull();
  });

  it("refuses .ddl XML, which needs a real document", () => {
    expect(designFileFromText('<?xml version="1.0"?><DLabel><Page/></DLabel>')).toBeNull();
  });

  it("refuses a broken JSON body instead of throwing", () => {
    expect(designFileFromText('{ "pages": [')).toBeNull();
  });

  it("refuses plain text that is neither a design nor ZPL", () => {
    expect(designFileFromText("hello")).toBeNull();
  });
});
