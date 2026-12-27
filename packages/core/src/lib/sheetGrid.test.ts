import { describe, it, expect } from "vitest";
import { designAsPageLabel, type LabelConfig } from "../types/LabelConfig";
import { getAllLeaves, type LabelObject, type LeafObject, type Page } from "../types/Group";
import { markerOf, type Variable } from "../types/Variable";
import { sheetLayoutDots } from "./labelsAcross";
import { generateBatchZpl, generateZPL } from "./zplGenerator";
import { importZplText } from "./zplImportService";
import { parseDesignFile, serializeDesign } from "./designFile";

// A4 at 8 dpmm is 1680 x 2376 dots. 4 mm side margins, 5 mm top/bottom margins,
// 2 mm gaps, 3 columns and 8 rows: 24 labels of 528 x 273 dots at x 32/576/1120 and y 40/329/618/907/1196/1485/1774/2063.
const a4 = (order: "row" | "column" = "row"): LabelConfig => ({
  widthMm: 210,
  heightMm: 297,
  dpmm: 8,
  labelsAcross: {
    count: 3,
    gapMm: 2,
    rows: 8,
    rowGapMm: 2,
    marginLeftMm: 4,
    marginRightMm: 4,
    marginTopMm: 5,
    marginBottomMm: 5,
    order,
    separate: true,
  },
});

const baseLeaf = (): LeafObject => {
  const page = importZplText("^XA\n^FO50,60^A0N,30,30^FDx^FS\n^XZ", 8).pages[0];
  const [leaf] = getAllLeaves(page?.objects ?? []);
  if (!leaf) throw new Error("fixture");
  const { dirty: _dirty, ...plain } = leaf;
  return plain as LeafObject;
};

const withContent = (leaf: LeafObject, content: string): LabelObject =>
  ({ ...leaf, repeat: true, props: { ...leaf.props, content } }) as LabelObject;

const expectedRowMajorCells = () => {
  const cells: { x: number; y: number }[] = [];
  for (const y of [40, 329, 618, 907, 1196, 1485, 1774, 2063]) {
    for (const x of [32, 576, 1120]) cells.push({ x, y });
  }
  return cells;
};

describe("A4 sheet of 24 labels", () => {
  it("lays out 24 equal cells with the chosen data order", () => {
    const cells = sheetLayoutDots(designAsPageLabel(a4()))?.cellsDots ?? [];
    expect(cells).toHaveLength(24);
    expect(cells.every((c) => c.width === 528 && c.height === 273)).toBe(true);
    expect(cells.map((c) => [c.x, c.y])).toEqual(expectedRowMajorCells().map((c) => [c.x, c.y]));

    const columns = sheetLayoutDots(designAsPageLabel(a4("column")))?.cellsDots ?? [];
    expect(columns.map((c) => [c.x, c.y])).toEqual([
      ...Array.from({ length: 8 }, (_, r) => [32, 40 + r * 289]),
      ...Array.from({ length: 8 }, (_, r) => [576, 40 + r * 289]),
      ...Array.from({ length: 8 }, (_, r) => [1120, 40 + r * 289]),
    ]);
  });

  it("prints a repeating object on all 24 cells in row-major and column-major order", () => {
    const leaf = baseLeaf();
    const fo = (zpl: string) => zpl.match(/\^FO\d+,\d+/g) ?? [];
    const expected = (order: "row" | "column") => {
      const cells = sheetLayoutDots(designAsPageLabel(a4(order)))?.cellsDots ?? [];
      const home = cells[0];
      if (!home) throw new Error("fixture");
      return cells.map((c) => `^FO${50 + c.x - home.x},${60 + c.y - home.y}`);
    };
    expect(fo(generateZPL(a4("row"), [withContent(leaf, "CELL")]))).toEqual(expected("row"));
    expect(fo(generateZPL(a4("column"), [withContent(leaf, "CELL")]))).toEqual(expected("column"));
  });

  it("fills a sheet with 24 records, each cell taking its own, and starts a new sheet after 24", () => {
    const leaf = baseLeaf();
    const sku: Variable = { id: "v-sku", name: "sku", fnNumber: 1, defaultValue: "DEF" };
    const mapping = { bindings: { "v-sku": "SKU" }, headerSnapshot: ["SKU"] };
    const rows = Array.from({ length: 48 }, (_, i) => [`A${String(i + 1).padStart(2, "0")}`]);
    const dataset = { headers: ["SKU"], rows };
    const batch = (order: "row" | "column") =>
      generateBatchZpl(
        designAsPageLabel(a4(order)),
        [withContent(leaf, markerOf("sku"))],
        [sku],
        dataset,
        mapping,
      );
    const recalls = (zpl: string) =>
      zpl
        .split("\n^XA")
        .slice(1)
        .map((block) => block.match(/\^FN\d+\^FD[^^]*/g) ?? []);

    const rowMajor = batch("row");
    const rowMajorTemplate = rowMajor.split("\n^XA")[0] ?? "";
    expect(rowMajorTemplate.match(/\^FO\d+,\d+|\^FN\d+/g)?.slice(0, 4)).toEqual([
      "^FO50,60",
      "^FN1",
      "^FO594,60",
      "^FN101",
    ]);
    expect(recalls(rowMajor)).toHaveLength(2);
    expect(recalls(rowMajor)[0]).toHaveLength(24);
    expect(recalls(rowMajor)[0]?.[0]).toBe("^FN1^FDA01");
    expect(recalls(rowMajor)[0]?.[1]).toBe("^FN101^FDA02");
    expect(recalls(rowMajor)[0]?.[23]).toBe("^FN2301^FDA24");

    const columnMajor = batch("column");
    expect((columnMajor.split("\n^XA")[0] ?? "").match(/\^FO\d+,\d+|\^FN\d+/g)?.slice(0, 4)).toEqual([
      "^FO50,60",
      "^FN1",
      "^FO50,349",
      "^FN101",
    ]);
    expect(recalls(columnMajor)[0]?.[1]).toBe("^FN101^FDA02");
  });
});

describe("sheet geometry and page conditions in design files", () => {
  it("round-trips rows, margins, order and a conditional page", () => {
    const label = a4("column");
    const condition = {
      match: "all" as const,
      rules: [{ id: "r1", variableId: "v-sku", op: "notEmpty" as const, value: "" }],
    };
    const pages: Page[] = [{ objects: [withContent(baseLeaf(), "Hello")], printCondition: condition }];
    const loaded = parseDesignFile(serializeDesign(label, pages, [{ id: "v-sku", name: "sku", fnNumber: 1, defaultValue: "" }]));
    if (!loaded.ok) throw new Error("load failed");
    expect(loaded.value.label.labelsAcross).toEqual(label.labelsAcross);
    expect(loaded.value.pages[0]?.printCondition).toEqual(condition);
  });
});