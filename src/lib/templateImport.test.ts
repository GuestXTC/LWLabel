import { describe, expect, it } from "vitest";
import { cloudTemplateDesignFileFromText, designFileFromText } from "./templateImport";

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

describe("cloudTemplateDesignFileFromText", () => {
  const label = { widthMm: 50, heightMm: 30, dpmm: 8 };
  const valid = { schemaVersion: 7, label, pages: [{ objects: [] }] };

  it("accepts a valid persisted label design and returns the current schema", () => {
    expect(cloudTemplateDesignFileFromText(JSON.stringify(valid))).toEqual(valid);
  });

  it("upgrades an older valid design schema", () => {
    const old = { schemaVersion: 3, label, pages: [{ objects: [] }] };
    expect(cloudTemplateDesignFileFromText(JSON.stringify(old))).toMatchObject({ schemaVersion: 7, label });
  });

  it("refuses arbitrary JSON, even when it happens to contain a label key", () => {
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ label: "not a label", pages: [] }))).toBeNull();
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ name: "config", version: 2 }))).toBeNull();
  });

  it("refuses designs without a usable label size, density or page", () => {
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ ...valid, label: { ...label, widthMm: 0 } }))).toBeNull();
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ ...valid, label: { ...label, heightMm: -10 } }))).toBeNull();
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ ...valid, label: { ...label, dpmm: 0 } }))).toBeNull();
    expect(cloudTemplateDesignFileFromText(JSON.stringify({ ...valid, pages: [] }))).toBeNull();
  });

  it("refuses raw ZPL and broken JSON for template upload", () => {
    expect(cloudTemplateDesignFileFromText(ZPL)).toBeNull();
    expect(cloudTemplateDesignFileFromText("{broken")).toBeNull();
  });
});
