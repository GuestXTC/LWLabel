import { describe, expect, it } from "vitest";
import { generateBatchZpl, generateZPL } from "./zplGenerator";
import { importZplText } from "./zplImportService";
import { getAllLeaves, type LabelObject } from "../types/Group";
import type { LabelConfig, PageLabel } from "../types/LabelConfig";
import type { Variable } from "../types/Variable";
import { rotatedQrGraphic } from "./qrGraphic";
import { textSourcesOf } from "./textSource";

const label: LabelConfig = { widthMm: 60, heightMm: 40, dpmm: 8 };

function text(content: string, name?: string): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture");
  const { dirty: _dirty, ...plain } = leaf;
  return { ...plain, ...(name !== undefined ? { name } : {}), props: { ...leaf.props, content } } as LabelObject;
}
const v = (id: string, name: string, fnNumber: number, patch: Partial<Variable> = {}): Variable => ({
  id,
  name,
  fnNumber,
  defaultValue: "",
  ...patch,
});

describe("text sources and expr variables on ZPL export", () => {
  it("inlines a static text source referenced by another text", () => {
    const objects = [text("Hello", "Title"), text("«Title»")];
    const out = generateZPL(label, objects, []);
    expect(out).toContain("^FDHello^FS");
    expect(out).not.toContain("«Title»");
  });

  it("inlines a source's raw content so variables inside it keep their ^FE embed", () => {
    const variables = [v("v1", "SKU", 1, { defaultValue: "AB-12" })];
    const objects = [text("No.«SKU»", "Title"), text("«Title»")];
    const out = generateZPL(label, objects, variables);
    expect(out).toContain("^FN1^FDAB-12^FS");
    expect(out).toMatch(/\^FE#\^FDNo\.#1#\^FS/);
    expect(out).not.toContain("«");
  });

  it("emits the computed value of an expr variable instead of its stale default", () => {
    const variables = [
      v("v1", "SKU", 1, { defaultValue: "ab-12" }),
      v("v2", "Code", 2, { kind: "expr", formula: "upper(SKU)", defaultValue: "fallback" }),
    ];
    const out = generateZPL(label, [text("«Code»")], variables);
    expect(out).toContain("AB-12");
    expect(out).not.toContain("fallback");
  });

  it("lets an expr formula read a text source and keeps the computed default in a template slot", () => {
    const variables = [
      v("v1", "Code", 1, { kind: "expr", formula: "upper(left(Title, 5))", defaultValue: "fallback" }),
    ];
    const objects = [text("hello world", "Title"), text("ID-«Code»")];
    const out = generateZPL(label, objects, variables);
    expect(out).toContain("^FN1^FDHELLO^FS");
    expect(out).toMatch(/\^FE#\^FDID-#1#\^FS/);
    expect(out).not.toContain("fallback");
  });

  it("computes expr variables and text sources per dataset row in batch mode", () => {
    const variables = [
      v("v1", "SKU", 1, { defaultValue: "0000" }),
      v("v2", "Code", 2, { kind: "expr", formula: "upper(SKU)", defaultValue: "fallback" }),
      v("v3", "Label", 3, { kind: "expr", formula: 'concat(Title, "!")', defaultValue: "fallback" }),
    ];
    const objects = [text("S:«SKU»", "Title"), text("«Code»"), text("«Title»"), text("«Label»")];
    const dataset = { headers: ["sku"], rows: [["ab-12"], ["cd-34"]] };
    const mapping = { bindings: { v1: "sku" } };
    const zpl = generateBatchZpl({ ...label, storedFormatPath: "E:JOB.ZPL" } as PageLabel, objects, variables, dataset, mapping);
    const parsed = importZplText(zpl, 8);
    expect(parsed.batch?.dataset.rows).toEqual([
      ["ab-12", "AB-12", "S:ab-12!"],
      ["cd-34", "CD-34", "S:cd-34!"],
    ]);
    expect(zpl).toContain("S:#1#");
  });

  it("asks a prompt on a variable read only through a named text source", () => {
    const variables = [v("v1", "SKU", 1, { defaultValue: "A-1", prompt: "SKU?" })];
    const source = { ...text("No. «SKU»", "Title"), includeInExport: false } as LabelObject;
    const out = generateZPL(label, [source, text("«Title»")], variables);
    expect(out).toContain('^FN1"SKU?"');
    expect(out).toContain("No.");
    expect(out).not.toContain("«");
  });

  it("resolves a rotated QR through a text source before emitting its ^GFA", () => {
    const qr = {
      id: "qr",
      type: "qrcode",
      x: 20,
      y: 20,
      rotation: 0,
      props: { content: "«Title»", magnification: 3, errorCorrection: "M", model: 2, rotation: "R" },
    } as unknown as LabelObject;
    const source = text("hello world", "Title");
    const sources = textSourcesOf([source, qr], []);
    const expected = rotatedQrGraphic(qr as unknown as { type: string; props: object }, [], undefined, sources);
    expect(expected).not.toBeNull();
    const out = generateZPL(label, [source, qr], []);
    expect(out).toContain(expected!.gfa);
  });
});