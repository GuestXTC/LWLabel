import { describe, expect, it } from "vitest";
import { inPrintOrder, type RepeatCtx } from "./repeatCopies";
import { generateBatchZpl } from "./zplGenerator";
import { importZplText } from "./zplImportService";
import { getAllLeaves, type LabelObject } from "../types/Group";
import { designAsPageLabel, type LabelConfig } from "../types/LabelConfig";
import { type Variable } from "../types/Variable";

// Two labels of 240 dots, 16 dots apart.
const row: LabelConfig = { widthMm: 62, heightMm: 30, dpmm: 8, labelsAcross: { count: 2, gapMm: 2, separate: true } };
const sku: Variable = { id: "v-sku", name: "SKU", fnNumber: 1, defaultValue: "DEF" };
const code: Variable = { id: "v-code", name: "Code", fnNumber: 2, defaultValue: "C", kind: "expr", formula: "upper(Title)" };
const dataset = { headers: ["SKU"], rows: [["a"], ["b"], ["c"], ["d"]] };
const mapping = { bindings: { "v-sku": "SKU" }, headerSnapshot: ["SKU"] };

function text(id: string, content: string, labelIndex = 0, y = 30, name?: string): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture");
  const { dirty: _dirty, ...plain } = leaf;
  return {
    ...plain,
    id,
    x: leaf.x + 256 * labelIndex,
    y,
    ...(name !== undefined ? { name } : {}),
    props: { ...leaf.props, content },
  } as LabelObject;
}

describe("text sources on a row of separate labels", () => {
  it("resolves a source and a formula against the record of the label that uses them", () => {
    const objects = [
      text("src", "row «SKU»", 0, 30, "Title"),
      text("f-title", "«Title»", 1, 30),
      text("f-code", "«Code»", 1, 80),
    ];
    const ctx: RepeatCtx = { label: designAsPageLabel(row), variables: [sku, code] };
    const printed = inPrintOrder(objects, ctx);
    expect(getAllLeaves(printed.objects).map((l) => (l as { props: { content: string } }).props.content)).toEqual([
      "row «SKU»",
      "row «SKU~label1»",
      "«Code~label1»",
    ]);

    const zpl = generateBatchZpl(designAsPageLabel(row), objects, [sku, code], dataset, mapping);
    const parsed = importZplText(zpl, 8);
    // Fields on label 2 read row 2 and the formula over the text source too.
    expect(zpl).toContain("^FDrow #101#");
    expect(zpl).toContain("^FN101^FDb^FS");
    expect(zpl).toContain("^FN102^FDROW B^FS");
    expect(zpl).toContain("^FN101^FDd^FS");
    expect(zpl).toContain("^FN102^FDROW D^FS");
    expect(parsed.batch?.dataset.rows).toEqual([
      ["a", "b", "ROW B"],
      ["c", "d", "ROW D"],
    ]);
  });
});