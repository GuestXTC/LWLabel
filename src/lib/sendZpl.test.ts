import { describe, it, expect, beforeEach } from "vitest";
import { exportPrinterImpact } from "./exportImpact";
import { sendZpl } from "./sendZpl";
import { useLabelStore } from "../store/labelStore";
import type { Page } from "@lwlabel/core/types/Group";

const pages: Page[] = [
  { objects: [{ id: "t", type: "text", x: 10, y: 10, rotation: 0, props: { content: "[sku]", fontHeight: 30 } } as never] },
];
const dataset = {
  headers: ["sku"],
  rows: [["A1"], ["B2"], ["C3"]],
  source: { kind: "csv" as const, filename: "t.csv", importedAt: "", encoding: "utf-8", delimiter: ",", rowCount: 3 },
  activeRowIndex: 0,
};

beforeEach(() => {
  useLabelStore.setState({
    label: { widthMm: 50, heightMm: 30, dpmm: 8 },
    pages,
    currentPageIndex: 0,
    variables: [{ id: "v1", name: "sku", fnNumber: 1, defaultValue: "" }],
    dataset: null,
    datasetRowSelection: null,
    columnMapping: null,
    keepExportMetadata: false,
  });
});

describe("sendZpl", () => {
  it("emits the document when no dataset is mapped", () => {
    const zpl = sendZpl(useLabelStore.getState());
    expect(zpl).toContain("^FD[sku]");
    expect(zpl).not.toContain("^XF");
  });

  it("emits the batch job once a dataset is mapped", () => {
    useLabelStore.setState({ dataset, columnMapping: { bindings: { v1: "sku" }, headerSnapshot: ["sku"] } });
    const zpl = sendZpl(useLabelStore.getState());

    expect(zpl).toContain("^DFR:LBL.ZPL");
    expect(zpl.match(/\^XFR:LBL\.ZPL/g)).toHaveLength(3);
  });

  it("asks the page's host commands once per job, in the first recall block", () => {
    useLabelStore.setState({ pages: [{ ...pages[0]!, hostCommands: ["~HS"] }], dataset, columnMapping: { bindings: { v1: "sku" }, headerSnapshot: ["sku"] } });
    const zpl = sendZpl(useLabelStore.getState());
    expect(zpl.split("~HS")).toHaveLength(2);
    expect(zpl.indexOf("^DFR:LBL.ZPL")).toBeLessThan(zpl.indexOf("~HS"));
    expect(sendZpl(useLabelStore.getState(), 1).split("~HS")).toHaveLength(2);
  });

  it("emits only the selected dataset rows for a batch job", () => {
    useLabelStore.setState({
      dataset,
      datasetRowSelection: [0, 2],
      columnMapping: { bindings: { v1: "sku" }, headerSnapshot: ["sku"] },
    });
    const zpl = sendZpl(useLabelStore.getState());
    expect(zpl.match(/\^XFR:LBL\.ZPL/g)).toHaveLength(2);
  });

  it("keeps the printer impact of the whole job in a one-row sample", () => {
    useLabelStore.setState({ dataset, columnMapping: { bindings: { v1: "sku" }, headerSnapshot: ["sku"] } });
    const s = useLabelStore.getState();

    expect(sendZpl(s, 1).match(/\^XFR:LBL\.ZPL/g)).toHaveLength(1);
    expect(exportPrinterImpact(sendZpl(s, 1))).toEqual(exportPrinterImpact(sendZpl(s)));
  });

  it("keeps every page when software serial scheduling expands a multi-page document", () => {
    const serial = (seed: string) => ({
      content: seed,
      serial: { increment: 1, zplMode: "SN", schedule: { enabled: true, copiesMode: "perCopy" } },
    });
    const multiPage: Page[] = [
      { objects: [{ id: "s1", type: "text", x: 10, y: 10, rotation: 0, props: { ...serial("0001"), fontHeight: 30 } } as never] },
      { objects: [{ id: "p2", type: "text", x: 10, y: 10, rotation: 0, props: { content: "SECOND PAGE", fontHeight: 30 } } as never] },
    ];
    useLabelStore.setState({
      label: { widthMm: 50, heightMm: 30, dpmm: 8, printQuantity: 2 },
      pages: multiPage,
    });
    const zpl = sendZpl(useLabelStore.getState());
    expect(zpl.match(/\^XA/g)).toHaveLength(4);
    expect(zpl.match(/SECOND PAGE/g)).toHaveLength(2);
    expect(zpl.match(/\^FD0001\^FS/g)).toHaveLength(1);
    expect(zpl.match(/\^FD0002\^FS/g)).toHaveLength(1);
    expect(zpl).not.toContain("^SN");
    expect(zpl).not.toContain("^PQ");
  });

  it("switches conditional template pages per dataset record", () => {
    const conditioned: Page[] = [
      { objects: [{ id: "t1", type: "text", x: 10, y: 10, rotation: 0, props: { content: "PAGE1 [sku]", fontHeight: 30 } } as never] },
      {
        objects: [{ id: "t2", type: "text", x: 10, y: 10, rotation: 0, props: { content: "PAGE2 [sku]", fontHeight: 30 } } as never],
        printCondition: { match: "all", rules: [{ id: "r1", variableId: "v1", op: "equals", value: "A1" }] },
      },
    ];
    useLabelStore.setState({
      pages: conditioned,
      dataset,
      columnMapping: { bindings: { v1: "sku" }, headerSnapshot: ["sku"] },
    });
    const zpl = sendZpl(useLabelStore.getState());
    expect(zpl.match(/PAGE1/g) ?? []).toHaveLength(3);
    expect(zpl.match(/PAGE2/g) ?? []).toHaveLength(1);
    expect(zpl.match(/\^XFR:LBL\.ZPL/g) ?? []).toHaveLength(4);
  });
});
